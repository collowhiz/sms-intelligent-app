const { Client } = require('pg');
require('dotenv').config();

async function initializeDatabase() {
    const client = new Client({
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
    });

    try {
        await client.connect();
        console.log('Connected to PostgreSQL database');

        // Create messages table
        const createMessagesTable = `
            CREATE TABLE IF NOT EXISTS messages (
                id SERIAL PRIMARY KEY,
                message_sid VARCHAR(255) UNIQUE,
                from_number VARCHAR(20) NOT NULL,
                to_number VARCHAR(20) NOT NULL,
                message_body TEXT NOT NULL,
                message_type VARCHAR(50) DEFAULT 'regular',
                is_confirmation_code BOOLEAN DEFAULT false,
                extracted_code VARCHAR(20),
                status VARCHAR(50) DEFAULT 'received',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                processed_at TIMESTAMP,
                forwarded_to_alignerr BOOLEAN DEFAULT false
            );
        `;

        // Create conversations table for tracking ongoing conversations
        const createConversationsTable = `
            CREATE TABLE IF NOT EXISTS conversations (
                id SERIAL PRIMARY KEY,
                phone_number VARCHAR(20) UNIQUE NOT NULL,
                contact_name VARCHAR(255),
                last_message_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                is_active BOOLEAN DEFAULT true,
                notes TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `;

        // Create sent_messages table for tracking outgoing messages
        const createSentMessagesTable = `
            CREATE TABLE IF NOT EXISTS sent_messages (
                id SERIAL PRIMARY KEY,
                message_sid VARCHAR(255) UNIQUE,
                to_number VARCHAR(20) NOT NULL,
                from_number VARCHAR(20) NOT NULL,
                message_body TEXT NOT NULL,
                status VARCHAR(50) DEFAULT 'sent',
                conversation_id INTEGER REFERENCES conversations(id),
                sent_by VARCHAR(100) DEFAULT 'system',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `;

        // Create indexes for better performance
        const createIndexes = `
            CREATE INDEX IF NOT EXISTS idx_messages_from_number ON messages(from_number);
            CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);
            CREATE INDEX IF NOT EXISTS idx_messages_type ON messages(message_type);
            CREATE INDEX IF NOT EXISTS idx_conversations_phone ON conversations(phone_number);
            CREATE INDEX IF NOT EXISTS idx_sent_messages_to_number ON sent_messages(to_number);
        `;

        await client.query(createMessagesTable);
        console.log('✓ Created messages table');

        await client.query(createConversationsTable);
        console.log('✓ Created conversations table');

        await client.query(createSentMessagesTable);
        console.log('✓ Created sent_messages table');

        await client.query(createIndexes);
        console.log('✓ Created database indexes');

        console.log('Database initialization completed successfully!');

    } catch (error) {
        console.error('Error initializing database:', error);
    } finally {
        await client.end();
    }
}

// Run if called directly
if (require.main === module) {
    initializeDatabase();
}

module.exports = initializeDatabase;