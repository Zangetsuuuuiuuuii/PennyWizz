const express = require('express');
const notification = express.Router();
const { auth } = require('../middleware/auth');
const { logger } = require('../middleware/logger');
const db = require('../db/dbConfig');
const nodemailer = require('nodemailer');

// Email transporter configuration
const transporter = nodemailer.createTransporter({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// Get user notifications
notification.get('/', auth, async (req, res) => {
  try {
    const { page = 1, limit = 20, unreadOnly = false } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = `
      SELECT 
        notification_id,
        user_id,
        title,
        message,
        type,
        is_read,
        created_at,
        action_url,
        metadata
      FROM notifications 
      WHERE user_id = $1
    `;

    const params = [req.user.uid];
    let paramIndex = 2;

    if (unreadOnly === 'true') {
      query += ` AND is_read = false`;
    }

    query += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(parseInt(limit), offset);

    const notifications = await db.any(query, params);

    // Get total count
    let countQuery = `SELECT COUNT(*) as total FROM notifications WHERE user_id = $1`;
    const countParams = [req.user.uid];

    if (unreadOnly === 'true') {
      countQuery += ` AND is_read = false`;
    }

    const totalCount = await db.one(countQuery, countParams);

    res.json({
      notifications,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: parseInt(totalCount.total),
        totalPages: Math.ceil(totalCount.total / parseInt(limit))
      }
    });

  } catch (error) {
    logger.error('Get notifications error:', error);
    res.status(500).json({ error: 'Failed to get notifications' });
  }
});

// Mark notification as read
notification.put('/:id/read', auth, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.one(`
      UPDATE notifications 
      SET is_read = true, read_at = NOW()
      WHERE notification_id = $1 AND user_id = $2
      RETURNING *
    `, [id, req.user.uid]);

    res.json({ message: 'Notification marked as read', notification: result });

  } catch (error) {
    logger.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

// Mark all notifications as read
notification.put('/read-all', auth, async (req, res) => {
  try {
    const result = await db.result(`
      UPDATE notifications 
      SET is_read = true, read_at = NOW()
      WHERE user_id = $1 AND is_read = false
    `, [req.user.uid]);

    res.json({ 
      message: 'All notifications marked as read', 
      updatedCount: result.rowCount 
    });

  } catch (error) {
    logger.error('Mark all notifications read error:', error);
    res.status(500).json({ error: 'Failed to mark all notifications as read' });
  }
});

// Delete notification
notification.delete('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.result(`
      DELETE FROM notifications 
      WHERE notification_id = $1 AND user_id = $2
    `, [id, req.user.uid]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    res.json({ message: 'Notification deleted successfully' });

  } catch (error) {
    logger.error('Delete notification error:', error);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

// Get notification preferences
notification.get('/preferences', auth, async (req, res) => {
  try {
    const preferences = await db.oneOrNone(`
      SELECT 
        email_notifications,
        push_notifications,
        price_alerts,
        new_product_alerts,
        discount_alerts,
        review_reminders,
        weekly_summary
      FROM notification_preferences 
      WHERE user_id = $1
    `, [req.user.uid]);

    res.json({ preferences: preferences || getDefaultPreferences() });

  } catch (error) {
    logger.error('Get notification preferences error:', error);
    res.status(500).json({ error: 'Failed to get notification preferences' });
  }
});

// Update notification preferences
notification.put('/preferences', auth, async (req, res) => {
  try {
    const {
      email_notifications,
      push_notifications,
      price_alerts,
      new_product_alerts,
      discount_alerts,
      review_reminders,
      weekly_summary
    } = req.body;

    const result = await db.one(`
      INSERT INTO notification_preferences (
        user_id, email_notifications, push_notifications, price_alerts,
        new_product_alerts, discount_alerts, review_reminders, weekly_summary
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (user_id) DO UPDATE SET
        email_notifications = EXCLUDED.email_notifications,
        push_notifications = EXCLUDED.push_notifications,
        price_alerts = EXCLUDED.price_alerts,
        new_product_alerts = EXCLUDED.new_product_alerts,
        discount_alerts = EXCLUDED.discount_alerts,
        review_reminders = EXCLUDED.review_reminders,
        weekly_summary = EXCLUDED.weekly_summary,
        updated_at = NOW()
      RETURNING *
    `, [
      req.user.uid, email_notifications, push_notifications, price_alerts,
      new_product_alerts, discount_alerts, review_reminders, weekly_summary
    ]);

    res.json({ 
      message: 'Notification preferences updated', 
      preferences: result 
    });

  } catch (error) {
    logger.error('Update notification preferences error:', error);
    res.status(500).json({ error: 'Failed to update notification preferences' });
  }
});

// Create price alert
notification.post('/price-alerts', auth, async (req, res) => {
  try {
    const { product_id, target_price, alert_type = 'below' } = req.body;

    // Check if product exists
    const product = await db.oneOrNone(`
      SELECT product_name FROM product WHERE product_id = $1
    `, [product_id]);

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Check if alert already exists
    const existingAlert = await db.oneOrNone(`
      SELECT * FROM price_alerts 
      WHERE user_id = $1 AND product_id = $2 AND is_active = true
    `, [req.user.uid, product_id]);

    if (existingAlert) {
      return res.status(409).json({ error: 'Price alert already exists for this product' });
    }

    const alert = await db.one(`
      INSERT INTO price_alerts (
        user_id, product_id, target_price, alert_type, created_at
      ) VALUES ($1, $2, $3, $4, NOW())
      RETURNING *
    `, [req.user.uid, product_id, target_price, alert_type]);

    res.status(201).json({ 
      message: 'Price alert created successfully', 
      alert 
    });

  } catch (error) {
    logger.error('Create price alert error:', error);
    res.status(500).json({ error: 'Failed to create price alert' });
  }
});

// Get user's price alerts
notification.get('/price-alerts', auth, async (req, res) => {
  try {
    const alerts = await db.any(`
      SELECT 
        pa.alert_id,
        pa.product_id,
        pa.target_price,
        pa.alert_type,
        pa.is_active,
        pa.created_at,
        p.product_name,
        p.product_image,
        p.product_brand,
        MIN(sp.product_price) as current_min_price,
        MAX(sp.product_price) as current_max_price
      FROM price_alerts pa
      JOIN product p ON pa.product_id = p.product_id
      LEFT JOIN store_product sp ON p.product_id = sp.product_id
      WHERE pa.user_id = $1
      GROUP BY pa.alert_id, pa.product_id, pa.target_price, pa.alert_type, 
               pa.is_active, pa.created_at, p.product_name, p.product_image, p.product_brand
      ORDER BY pa.created_at DESC
    `, [req.user.uid]);

    res.json({ alerts });

  } catch (error) {
    logger.error('Get price alerts error:', error);
    res.status(500).json({ error: 'Failed to get price alerts' });
  }
});

// Delete price alert
notification.delete('/price-alerts/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.result(`
      DELETE FROM price_alerts 
      WHERE alert_id = $1 AND user_id = $2
    `, [id, req.user.uid]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Price alert not found' });
    }

    res.json({ message: 'Price alert deleted successfully' });

  } catch (error) {
    logger.error('Delete price alert error:', error);
    res.status(500).json({ error: 'Failed to delete price alert' });
  }
});

// Send notification (internal function)
const sendNotification = async (userId, title, message, type = 'info', actionUrl = null, metadata = {}) => {
  try {
    const notification = await db.one(`
      INSERT INTO notifications (
        user_id, title, message, type, action_url, metadata, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
      RETURNING *
    `, [userId, title, message, type, actionUrl, JSON.stringify(metadata)]);

    // Check user preferences
    const preferences = await db.oneOrNone(`
      SELECT email_notifications, push_notifications 
      FROM notification_preferences 
      WHERE user_id = $1
    `, [userId]);

    if (preferences?.email_notifications) {
      await sendEmailNotification(userId, title, message, type);
    }

    if (preferences?.push_notifications) {
      await sendPushNotification(userId, title, message, type);
    }

    return notification;
  } catch (error) {
    logger.error('Send notification error:', error);
    throw error;
  }
};

// Send email notification
const sendEmailNotification = async (userId, title, message, type) => {
  try {
    const user = await db.one(`
      SELECT shopper_email, shopper_first_name 
      FROM shopper 
      WHERE shopper_firebase_uid = $1
    `, [userId]);

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: user.shopper_email,
      subject: `SmartCart: ${title}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2c3e50;">SmartCart Notification</h2>
          <p>Hello ${user.shopper_first_name},</p>
          <p>${message}</p>
          <p style="color: #7f8c8d; font-size: 12px;">
            You can manage your notification preferences in your account settings.
          </p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    logger.info(`Email notification sent to ${user.shopper_email}`);

  } catch (error) {
    logger.error('Send email notification error:', error);
  }
};

// Send push notification (placeholder for future implementation)
const sendPushNotification = async (userId, title, message, type) => {
  try {
    // This would integrate with a push notification service like Firebase Cloud Messaging
    logger.info(`Push notification would be sent to user ${userId}: ${title}`);
  } catch (error) {
    logger.error('Send push notification error:', error);
  }
};

// Get default notification preferences
const getDefaultPreferences = () => ({
  email_notifications: true,
  push_notifications: true,
  price_alerts: true,
  new_product_alerts: false,
  discount_alerts: true,
  review_reminders: false,
  weekly_summary: true
});

// Check price alerts (to be called by a scheduled job)
const checkPriceAlerts = async () => {
  try {
    const alerts = await db.any(`
      SELECT 
        pa.alert_id,
        pa.user_id,
        pa.product_id,
        pa.target_price,
        pa.alert_type,
        p.product_name,
        MIN(sp.product_price) as current_price
      FROM price_alerts pa
      JOIN product p ON pa.product_id = p.product_id
      JOIN store_product sp ON p.product_id = sp.product_id
      WHERE pa.is_active = true
      GROUP BY pa.alert_id, pa.user_id, pa.product_id, pa.target_price, 
               pa.alert_type, p.product_name
    `);

    for (const alert of alerts) {
      let shouldTrigger = false;

      if (alert.alert_type === 'below' && alert.current_price <= alert.target_price) {
        shouldTrigger = true;
      } else if (alert.alert_type === 'above' && alert.current_price >= alert.target_price) {
        shouldTrigger = true;
      }

      if (shouldTrigger) {
        await sendNotification(
          alert.user_id,
          'Price Alert',
          `The price of ${alert.product_name} is now $${alert.current_price.toFixed(2)}!`,
          'price_alert',
          `/products/${alert.product_id}`,
          { product_id: alert.product_id, target_price: alert.target_price, current_price: alert.current_price }
        );

        // Deactivate the alert
        await db.none(`
          UPDATE price_alerts 
          SET is_active = false, triggered_at = NOW()
          WHERE alert_id = $1
        `, [alert.alert_id]);
      }
    }

    logger.info(`Checked ${alerts.length} price alerts`);
  } catch (error) {
    logger.error('Check price alerts error:', error);
  }
};

module.exports = {
  notification,
  sendNotification,
  checkPriceAlerts
};
