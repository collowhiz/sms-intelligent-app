// const db = require('../config/database');
// const twilio = require('twilio');
// const axios = require('axios');

// class MessageService {
//     constructor() {
//         this.twilioClient = twilio(
//             process.env.TWILIO_ACCOUNT_SID,
//             process.env.TWILIO_AUTH_TOKEN
//         );
//     }

//     // Check if message contains a confirmation code
//     isConfirmationCode(messageBody) {
//         const patterns = [
//             /\b\d{4,8}\b/, // 4-8 digit codes
//             /\bcode[:\s]*\d{4,8}/i, // "code: 123456"
//             /\bverification[:\s]*\d{4,8}/i, // "verification: 123456"
//             /\bconfirm[:\s]*\d{4,8}/i, // "confirm: 123456"
//             /\botp[:\s]*\d{4,8}/i, // "OTP: 123456"
//             /your code is \d{4,8}/i, // "Your code is 123456"
//         ];

//         return patterns.some(pattern => pattern.test(messageBody));
//     }

//     // Extract confirmation code from message
//     extractConfirmationCode(messageBody) {
//         const patterns = [
//             /\b(\d{4,8})\b/, // Simple digit extraction
//             /\bcode[:\s]*(\d{4,8})/i,
//             /\bverification[:\s]*(\d{4,8})/i,
//             /\bconfirm[:\s]*(\d{4,8})/i,
//             /\botp[:\s]*(\d{4,8})/i,
//             /your code is (\d{4,8})/i,
//         ];

//         for (const pattern of patterns) {
//             const match = messageBody.match(pattern);
//             if (match) {
//                 return match[1];
//             }
//         }
//         return null;
//     }

//     // Save incoming message to database
//     async saveIncomingMessage(messageData) {
//         const {
//             MessageSid,
//             From,
//             To,
//             Body
//         } = messageData;

//         const isConfCode = this.isConfirmationCode(Body);
//         const extractedCode = isConfCode ? this.extractConfirmationCode(Body) : null;
//         const messageType = isConfCode ? 'confirmation_code' : 'regular';

//         try {
//             const result = await db.query(`
//                 INSERT INTO messages (
//                     message_sid, from_number, to_number, message_body, 
//                     message_type, is_confirmation_code, extracted_code
//                 ) VALUES ($1, $2, $3, $4, $5, $6, $7)
//                 RETURNING *
//             `, [MessageSid, From, To, Body, messageType, isConfCode, extractedCode]);

//             // Create or update conversation
//             await this.updateConversation(From);

//             return result.rows[0];
//         } catch (error) {
//             console.error('Error saving message:', error);
//             throw error;
//         }
//     }

//     // Update or create conversation record
//     async updateConversation(phoneNumber) {
//         try {
//             await db.query(`
//                 INSERT INTO conversations (phone_number, last_message_at) 
//                 VALUES ($1, CURRENT_TIMESTAMP)
//                 ON CONFLICT (phone_number) 
//                 DO UPDATE SET 
//                     last_message_at = CURRENT_TIMESTAMP,
//                     is_active = true
//             `, [phoneNumber]);
//         } catch (error) {
//             console.error('Error updating conversation:', error);
//         }
//     }

//     // Forward confirmation code to Alignerr
//     async forwardToAlignerr(message) {
//         if (!process.env.ALIGNERR_WEBHOOK_URL || !message.is_confirmation_code) {
//             return false;
//         }

//         try {
//             const payload = {
//                 from: message.from_number,
//                 code: message.extracted_code,
//                 original_message: message.message_body,
//                 timestamp: message.created_at
//             };

//             const response = await axios.post(process.env.ALIGNERR_WEBHOOK_URL, payload, {
//                 headers: {
//                     'Content-Type': 'application/json'
//                 },
//                 timeout: 10000 // 10 second timeout
//             });

//             // Mark as forwarded
//             await db.query(
//                 'UPDATE messages SET forwarded_to_alignerr = true, processed_at = CURRENT_TIMESTAMP WHERE id = $1',
//                 [message.id]
//             );

//             console.log('Successfully forwarded to Alignerr:', response.status);
//             return true;
//         } catch (error) {
//             console.error('Error forwarding to Alignerr:', error);
//             return false;
//         }
//     }

//     // Send SMS message
//     async sendMessage(to, body, fromNumber = null) {
//         try {
//             const from = fromNumber || process.env.TWILIO_PHONE_NUMBER;
            
//             const message = await this.twilioClient.messages.create({
//                 body: body,
//                 from: from,
//                 to: to
//             });

//             // Save sent message to database
//             await db.query(`
//                 INSERT INTO sent_messages (
//                     message_sid, to_number, from_number, message_body, sent_by
//                 ) VALUES ($1, $2, $3, $4, $5)
//             `, [message.sid, to, from, body, 'console']);

//             return message;
//         } catch (error) {
//             console.error('Error sending message:', error);
//             throw error;
//         }
//     }

//     // Get conversation history
//     async getConversationHistory(phoneNumber, limit = 50) {
//         try {
//             // Get received messages
//             const receivedMessages = await db.query(`
//                 SELECT 'received' as direction, message_body as body, created_at, message_type
//                 FROM messages 
//                 WHERE from_number = $1 
//                 ORDER BY created_at DESC 
//                 LIMIT $2
//             `, [phoneNumber, limit]);

//             // Get sent messages
//             const sentMessages = await db.query(`
//                 SELECT 'sent' as direction, message_body as body, created_at, 'regular' as message_type
//                 FROM sent_messages 
//                 WHERE to_number = $1 
//                 ORDER BY created_at DESC 
//                 LIMIT $2
//             `, [phoneNumber, limit]);

//             // Combine and sort by timestamp
//             const allMessages = [
//                 ...receivedMessages.rows,
//                 ...sentMessages.rows
//             ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

//             return allMessages.slice(0, limit);
//         } catch (error) {
//             console.error('Error getting conversation history:', error);
//             throw error;
//         }
//     }

//     // Get recent conversations
//     async getRecentConversations(limit = 20) {
//         try {
//             const result = await db.query(`
//                 SELECT 
//                     c.*,
//                     m.message_body as last_message,
//                     m.created_at as last_message_time,
//                     COUNT(m2.id) as unread_count
//                 FROM conversations c
//                 LEFT JOIN messages m ON m.from_number = c.phone_number
//                     AND m.created_at = c.last_message_at
//                 LEFT JOIN messages m2 ON m2.from_number = c.phone_number
//                     AND m2.status = 'received'
//                 WHERE c.is_active = true
//                 GROUP BY c.id, m.message_body, m.created_at
//                 ORDER BY c.last_message_at DESC
//                 LIMIT $1
//             `, [limit]);

//             return result.rows;
//         } catch (error) {
//             console.error('Error getting recent conversations:', error);
//             throw error;
//         }
//     }

//     // Get confirmation codes
//     async getConfirmationCodes(limit = 50) {
//         try {
//             const result = await db.query(`
//                 SELECT * FROM messages 
//                 WHERE is_confirmation_code = true 
//                 ORDER BY created_at DESC 
//                 LIMIT $1
//             `, [limit]);

//             return result.rows;
//         } catch (error) {
//             console.error('Error getting confirmation codes:', error);
//             throw error;
//         }
//     }
// }

// module.exports = new MessageService();
const db = require('../config/database');
const twilio = require('twilio');
const axios = require('axios');

class MessageService {
    constructor() {
        this.twilioClient = twilio(
            process.env.TWILIO_ACCOUNT_SID,
            process.env.TWILIO_AUTH_TOKEN
        );
    }

    // Check if message contains a confirmation code
    isConfirmationCode(messageBody) {
        const patterns = [
            /\b\d{4,8}\b/, // 4-8 digit codes
            /\bcode[:\s]*\d{4,8}/i, // "code: 123456"
            /\bverification[:\s]*\d{4,8}/i, // "verification: 123456"
            /\bconfirm[:\s]*\d{4,8}/i, // "confirm: 123456"
            /\botp[:\s]*\d{4,8}/i, // "OTP: 123456"
            /your code is \d{4,8}/i, // "Your code is 123456"
        ];

        return patterns.some(pattern => pattern.test(messageBody));
    }

    // Extract confirmation code from message
    extractConfirmationCode(messageBody) {
        const patterns = [
            /\b(\d{4,8})\b/, // Simple digit extraction
            /\bcode[:\s]*(\d{4,8})/i,
            /\bverification[:\s]*(\d{4,8})/i,
            /\bconfirm[:\s]*(\d{4,8})/i,
            /\botp[:\s]*(\d{4,8})/i,
            /your code is (\d{4,8})/i,
        ];

        for (const pattern of patterns) {
            const match = messageBody.match(pattern);
            if (match) {
                return match[1];
            }
        }
        return null;
    }

    // Save incoming message to database - Updated to handle Messaging Service webhooks
    async saveIncomingMessage(messageData) {
        const {
            MessageSid,
            From,
            To,
            Body,
            MessagingServiceSid // This will be present for Messaging Service webhooks
        } = messageData;

        const isConfCode = this.isConfirmationCode(Body);
        const extractedCode = isConfCode ? this.extractConfirmationCode(Body) : null;
        const messageType = isConfCode ? 'confirmation_code' : 'regular';

        // Log if this came from a Messaging Service
        if (MessagingServiceSid) {
            console.log(`Message received via Messaging Service: ${MessagingServiceSid}`);
        }

        try {
            const result = await db.query(`
                INSERT INTO messages (
                    message_sid, from_number, to_number, message_body, 
                    message_type, is_confirmation_code, extracted_code,
                    messaging_service_sid
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                RETURNING *
            `, [MessageSid, From, To, Body, messageType, isConfCode, extractedCode, MessagingServiceSid]);

            // Create or update conversation
            await this.updateConversation(From);

            return result.rows[0];
        } catch (error) {
            console.error('Error saving message:', error);
            throw error;
        }
    }

    // Update or create conversation record
    async updateConversation(phoneNumber) {
        try {
            await db.query(`
                INSERT INTO conversations (phone_number, last_message_at) 
                VALUES ($1, CURRENT_TIMESTAMP)
                ON CONFLICT (phone_number) 
                DO UPDATE SET 
                    last_message_at = CURRENT_TIMESTAMP,
                    is_active = true
            `, [phoneNumber]);
        } catch (error) {
            console.error('Error updating conversation:', error);
        }
    }

    // Forward confirmation code to Alignerr
    async forwardToAlignerr(message) {
        if (!process.env.ALIGNERR_WEBHOOK_URL || !message.is_confirmation_code) {
            return false;
        }

        try {
            const payload = {
                from: message.from_number,
                code: message.extracted_code,
                original_message: message.message_body,
                timestamp: message.created_at
            };

            const response = await axios.post(process.env.ALIGNERR_WEBHOOK_URL, payload, {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 10000 // 10 second timeout
            });

            // Mark as forwarded
            await db.query(
                'UPDATE messages SET forwarded_to_alignerr = true, processed_at = CURRENT_TIMESTAMP WHERE id = $1',
                [message.id]
            );

            console.log('Successfully forwarded to Alignerr:', response.status);
            return true;
        } catch (error) {
            console.error('Error forwarding to Alignerr:', error);
            return false;
        }
    }

    // Send SMS message - Updated to use Messaging Service when available
    async sendMessage(to, body, fromNumber = null) {
        try {
            // Prepare message options
            const messageOptions = {
                body: body,
                to: to
            };

            // Use Messaging Service if configured, otherwise use phone number
            if (process.env.TWILIO_MESSAGING_SERVICE_SID) {
                messageOptions.messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID;
                console.log(`Sending via Messaging Service: ${process.env.TWILIO_MESSAGING_SERVICE_SID}`);
            } else {
                messageOptions.from = fromNumber || process.env.TWILIO_PHONE_NUMBER;
                console.log(`Sending from phone number: ${messageOptions.from}`);
            }
            
            const message = await this.twilioClient.messages.create(messageOptions);

            // Save sent message to database
            await db.query(`
                INSERT INTO sent_messages (
                    message_sid, to_number, from_number, message_body, sent_by,
                    messaging_service_sid, delivery_status
                ) VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [
                message.sid, 
                to, 
                messageOptions.from || 'messaging_service', 
                body, 
                'console',
                process.env.TWILIO_MESSAGING_SERVICE_SID,
                'sent'
            ]);

            return message;
        } catch (error) {
            console.error('Error sending message:', error);
            throw error;
        }
    }

    // Get conversation history
    async getConversationHistory(phoneNumber, limit = 50) {
        try {
            // Get received messages
            const receivedMessages = await db.query(`
                SELECT 'received' as direction, message_body as body, created_at, message_type
                FROM messages 
                WHERE from_number = $1 
                ORDER BY created_at DESC 
                LIMIT $2
            `, [phoneNumber, limit]);

            // Get sent messages
            const sentMessages = await db.query(`
                SELECT 'sent' as direction, message_body as body, created_at, 'regular' as message_type
                FROM sent_messages 
                WHERE to_number = $1 
                ORDER BY created_at DESC 
                LIMIT $2
            `, [phoneNumber, limit]);

            // Combine and sort by timestamp
            const allMessages = [
                ...receivedMessages.rows,
                ...sentMessages.rows
            ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

            return allMessages.slice(0, limit);
        } catch (error) {
            console.error('Error getting conversation history:', error);
            throw error;
        }
    }

    // Get recent conversations
    async getRecentConversations(limit = 20) {
        try {
            const result = await db.query(`
                SELECT 
                    c.*,
                    m.message_body as last_message,
                    m.created_at as last_message_time,
                    COUNT(m2.id) as unread_count
                FROM conversations c
                LEFT JOIN messages m ON m.from_number = c.phone_number
                    AND m.created_at = c.last_message_at
                LEFT JOIN messages m2 ON m2.from_number = c.phone_number
                    AND m2.status = 'received'
                WHERE c.is_active = true
                GROUP BY c.id, m.message_body, m.created_at
                ORDER BY c.last_message_at DESC
                LIMIT $1
            `, [limit]);

            return result.rows;
        } catch (error) {
            console.error('Error getting recent conversations:', error);
            throw error;
        }
    }

    // Get confirmation codes
    async getConfirmationCodes(limit = 50) {
        try {
            const result = await db.query(`
                SELECT * FROM messages 
                WHERE is_confirmation_code = true 
                ORDER BY created_at DESC 
                LIMIT $1
            `, [limit]);

            return result.rows;
        } catch (error) {
            console.error('Error getting confirmation codes:', error);
            throw error;
        }
    }
}

module.exports = new MessageService();