const { Client } = require('pg');
require('dotenv').config();

async function updateDatabaseForMessagingService() {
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

        // Add columns for Messaging Service support
        const alterMessages = `
            ALTER TABLE messages 
            ADD COLUMN IF NOT EXISTS messaging_service_sid VARCHAR(255);
        `;

        const alterSentMessages = `
            ALTER TABLE sent_messages 
            ADD COLUMN IF NOT EXISTS messaging_service_sid VARCHAR(255),
            ADD COLUMN IF NOT EXISTS delivery_status VARCHAR(50) DEFAULT 'sent',
            ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        `;

        // Create indexes for better performance
        const createIndexes = `
            CREATE INDEX IF NOT EXISTS idx_messages_messaging_service ON messages(messaging_service_sid);
            CREATE INDEX IF NOT EXISTS idx_sent_messages_messaging_service ON sent_messages(messaging_service_sid);
            CREATE INDEX IF NOT EXISTS idx_sent_messages_status ON sent_messages(delivery_status);
        `;

        await client.query(alterMessages);
        console.log('✓ Updated messages table for Messaging Service');

        await client.query(alterSentMessages);
        console.log('✓ Updated sent_messages table for Messaging Service');

        await client.query(createIndexes);
        console.log('✓ Created Messaging Service indexes');

        console.log('Database update completed successfully!');

    } catch (error) {
        console.error('Error updating database:', error);
    } finally {
        await client.end();
    }
}

// Run if called directly
if (require.main === module) {
    updateDatabaseForMessagingService();
}

module.exports = updateDatabaseForMessagingService;