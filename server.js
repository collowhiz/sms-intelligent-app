// const express = require('express');
// const bodyParser = require('body-parser');
// const cors = require('cors');
// const http = require('http');
// const socketIo = require('socket.io');
// const path = require('path');
// require('dotenv').config();

// const messageService = require('./services/messageService');

// const app = express();
// const server = http.createServer(app);
// const io = socketIo(server, {
//     cors: {
//         origin: "*",
//         methods: ["GET", "POST"]
//     }
// });

// const PORT = process.env.PORT || 3000;

// // Middleware
// app.use(cors());
// app.use(bodyParser.json());
// app.use(bodyParser.urlencoded({ extended: true }));
// app.use(express.static(path.join(__dirname, 'public')));

// // Store connected sockets
// const connectedSockets = new Set();

// // Socket.IO connection handling
// io.on('connection', (socket) => {
//     console.log('Client connected:', socket.id);
//     connectedSockets.add(socket);

//     socket.on('disconnect', () => {
//         console.log('Client disconnected:', socket.id);
//         connectedSockets.delete(socket);
//     });

//     // Handle joining a conversation room
//     socket.on('join-conversation', (phoneNumber) => {
//         socket.join(`conversation-${phoneNumber}`);
//         console.log(`Socket ${socket.id} joined conversation ${phoneNumber}`);
//     });

//     // Handle leaving a conversation room
//     socket.on('leave-conversation', (phoneNumber) => {
//         socket.leave(`conversation-${phoneNumber}`);
//         console.log(`Socket ${socket.id} left conversation ${phoneNumber}`);
//     });
// });

// // Twilio webhook endpoint for incoming SMS
// app.post('/sms-webhook', async (req, res) => {
//     try {
//         console.log('Received SMS webhook:', req.body);

//         // Save message to database
//         const savedMessage = await messageService.saveIncomingMessage(req.body);
        
//         // Emit real-time update to connected clients
//         io.emit('new-message', {
//             id: savedMessage.id,
//             from: savedMessage.from_number,
//             to: savedMessage.to_number,
//             body: savedMessage.message_body,
//             type: savedMessage.message_type,
//             isConfirmationCode: savedMessage.is_confirmation_code,
//             extractedCode: savedMessage.extracted_code,
//             timestamp: savedMessage.created_at
//         });

//         // Emit to specific conversation room
//         io.to(`conversation-${savedMessage.from_number}`).emit('conversation-message', {
//             direction: 'received',
//             body: savedMessage.message_body,
//             timestamp: savedMessage.created_at,
//             type: savedMessage.message_type
//         });

//         // If it's a confirmation code, try to forward to Alignerr
//         if (savedMessage.is_confirmation_code) {
//             const forwarded = await messageService.forwardToAlignerr(savedMessage);
            
//             if (forwarded) {
//                 io.emit('code-forwarded', {
//                     messageId: savedMessage.id,
//                     code: savedMessage.extracted_code,
//                     from: savedMessage.from_number
//                 });
//             }
//         }

//         // Respond to Twilio (empty response is fine)
//         res.status(200).send('');

//     } catch (error) {
//         console.error('Error handling SMS webhook:', error);
//         res.status(500).send('Error processing message');
//     }
// });

// // API Routes

// // Get recent conversations
// app.get('/api/conversations', async (req, res) => {
//     try {
//         const conversations = await messageService.getRecentConversations();
//         res.json(conversations);
//     } catch (error) {
//         console.error('Error fetching conversations:', error);
//         res.status(500).json({ error: 'Failed to fetch conversations' });
//     }
// });

// // Get conversation history
// app.get('/api/conversations/:phoneNumber/messages', async (req, res) => {
//     try {
//         const { phoneNumber } = req.params;
//         const limit = parseInt(req.query.limit) || 50;
        
//         const messages = await messageService.getConversationHistory(phoneNumber, limit);
//         res.json(messages);
//     } catch (error) {
//         console.error('Error fetching conversation history:', error);
//         res.status(500).json({ error: 'Failed to fetch conversation history' });
//     }
// });

// // Send SMS message
// app.post('/api/send-message', async (req, res) => {
//     try {
//         const { to, body } = req.body;
        
//         if (!to || !body) {
//             return res.status(400).json({ error: 'Phone number and message body are required' });
//         }

//         const message = await messageService.sendMessage(to, body);
        
//         // Emit real-time update
//         io.emit('message-sent', {
//             to: to,
//             body: body,
//             sid: message.sid,
//             timestamp: new Date()
//         });

//         // Emit to specific conversation room
//         io.to(`conversation-${to}`).emit('conversation-message', {
//             direction: 'sent',
//             body: body,
//             timestamp: new Date(),
//             type: 'regular'
//         });

//         res.json({ 
//             success: true, 
//             messageSid: message.sid,
//             to: to,
//             body: body
//         });

//     } catch (error) {
//         console.error('Error sending message:', error);
//         res.status(500).json({ error: 'Failed to send message' });
//     }
// });

// // Get confirmation codes
// app.get('/api/confirmation-codes', async (req, res) => {
//     try {
//         const limit = parseInt(req.query.limit) || 50;
//         const codes = await messageService.getConfirmationCodes(limit);
//         res.json(codes);
//     } catch (error) {
//         console.error('Error fetching confirmation codes:', error);
//         res.status(500).json({ error: 'Failed to fetch confirmation codes' });
//     }
// });

// // Health check endpoint
// app.get('/health', (req, res) => {
//     res.json({ 
//         status: 'OK', 
//         timestamp: new Date(),
//         connectedSockets: connectedSockets.size
//     });
// });

// // Serve the web console
// app.get('/', (req, res) => {
//     res.sendFile(path.join(__dirname, 'public', 'index.html'));
// });

// // Error handling middleware
// app.use((error, req, res, next) => {
//     console.error('Unhandled error:', error);
//     res.status(500).json({ error: 'Internal server error' });
// });

// // Start server
// server.listen(PORT, () => {
//     console.log(`SMS Handler server running on port ${PORT}`);
//     console.log(`Webhook URL: http://localhost:${PORT}/sms-webhook`);
//     console.log(`Web Console: http://localhost:${PORT}`);
// });

// // Graceful shutdown
// process.on('SIGTERM', () => {
//     console.log('SIGTERM received, shutting down gracefully');
//     server.close(() => {
//         console.log('Process terminated');
//     });
// });

// module.exports = { app, server, io };
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
require('dotenv').config();

const messageService = require('./services/messageService');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Store connected sockets
const connectedSockets = new Set();

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);
    connectedSockets.add(socket);

    socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
        connectedSockets.delete(socket);
    });

    // Handle joining a conversation room
    socket.on('join-conversation', (phoneNumber) => {
        socket.join(`conversation-${phoneNumber}`);
        console.log(`Socket ${socket.id} joined conversation ${phoneNumber}`);
    });

    // Handle leaving a conversation room
    socket.on('leave-conversation', (phoneNumber) => {
        socket.leave(`conversation-${phoneNumber}`);
        console.log(`Socket ${socket.id} left conversation ${phoneNumber}`);
    });
});

// Twilio webhook endpoint for incoming SMS (works with both direct numbers and Messaging Service)
app.post('/sms-webhook', async (req, res) => {
    try {
        console.log('Received SMS webhook:', req.body);

        // Save message to database
        const savedMessage = await messageService.saveIncomingMessage(req.body);
        
        // Emit real-time update to connected clients
        io.emit('new-message', {
            id: savedMessage.id,
            from: savedMessage.from_number,
            to: savedMessage.to_number,
            body: savedMessage.message_body,
            type: savedMessage.message_type,
            isConfirmationCode: savedMessage.is_confirmation_code,
            extractedCode: savedMessage.extracted_code,
            timestamp: savedMessage.created_at,
            messagingServiceSid: savedMessage.messaging_service_sid
        });

        // Emit to specific conversation room
        io.to(`conversation-${savedMessage.from_number}`).emit('conversation-message', {
            direction: 'received',
            body: savedMessage.message_body,
            timestamp: savedMessage.created_at,
            type: savedMessage.message_type
        });

        // If it's a confirmation code, try to forward to Alignerr
        if (savedMessage.is_confirmation_code) {
            const forwarded = await messageService.forwardToAlignerr(savedMessage);
            
            if (forwarded) {
                io.emit('code-forwarded', {
                    messageId: savedMessage.id,
                    code: savedMessage.extracted_code,
                    from: savedMessage.from_number
                });
            }
        }

        // Respond to Twilio (empty response is fine)
        res.status(200).send('');

    } catch (error) {
        console.error('Error handling SMS webhook:', error);
        res.status(500).send('Error processing message');
    }
});

// Twilio delivery status webhook endpoint
app.post('/status-webhook', async (req, res) => {
    try {
        console.log('Received status webhook:', req.body);
        
        const { MessageSid, MessageStatus } = req.body;
        
        // Update message status in database
        if (MessageSid && MessageStatus) {
            await messageService.updateMessageStatus(MessageSid, MessageStatus);
            
            // Emit status update to connected clients
            io.emit('message-status-update', {
                messageSid: MessageSid,
                status: MessageStatus,
                timestamp: new Date()
            });
        }

        res.status(200).send('');
    } catch (error) {
        console.error('Error handling status webhook:', error);
        res.status(500).send('Error processing status');
    }
});

// API Routes

// Get recent conversations
app.get('/api/conversations', async (req, res) => {
    try {
        const conversations = await messageService.getRecentConversations();
        res.json(conversations);
    } catch (error) {
        console.error('Error fetching conversations:', error);
        res.status(500).json({ error: 'Failed to fetch conversations' });
    }
});

// Get conversation history
app.get('/api/conversations/:phoneNumber/messages', async (req, res) => {
    try {
        const { phoneNumber } = req.params;
        const limit = parseInt(req.query.limit) || 50;
        
        const messages = await messageService.getConversationHistory(phoneNumber, limit);
        res.json(messages);
    } catch (error) {
        console.error('Error fetching conversation history:', error);
        res.status(500).json({ error: 'Failed to fetch conversation history' });
    }
});

// Send SMS message
app.post('/api/send-message', async (req, res) => {
    try {
        const { to, body } = req.body;
        
        if (!to || !body) {
            return res.status(400).json({ error: 'Phone number and message body are required' });
        }

        const message = await messageService.sendMessage(to, body);
        
        // Emit real-time update
        io.emit('message-sent', {
            to: to,
            body: body,
            sid: message.sid,
            timestamp: new Date()
        });

        // Emit to specific conversation room
        io.to(`conversation-${to}`).emit('conversation-message', {
            direction: 'sent',
            body: body,
            timestamp: new Date(),
            type: 'regular'
        });

        res.json({ 
            success: true, 
            messageSid: message.sid,
            to: to,
            body: body
        });

    } catch (error) {
        console.error('Error sending message:', error);
        res.status(500).json({ error: 'Failed to send message' });
    }
});

// Get confirmation codes
app.get('/api/confirmation-codes', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 50;
        const codes = await messageService.getConfirmationCodes(limit);
        res.json(codes);
    } catch (error) {
        console.error('Error fetching confirmation codes:', error);
        res.status(500).json({ error: 'Failed to fetch confirmation codes' });
    }
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        timestamp: new Date(),
        connectedSockets: connectedSockets.size
    });
});

// Serve the web console
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Unhandled error:', error);
    res.status(500).json({ error: 'Internal server error' });
});

// Start server
server.listen(PORT, () => {
    console.log(`SMS Handler server running on port ${PORT}`);
    console.log(`Webhook URL: http://localhost:${PORT}/sms-webhook`);
    console.log(`Web Console: http://localhost:${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    server.close(() => {
        console.log('Process terminated');
    });
});

module.exports = { app, server, io };