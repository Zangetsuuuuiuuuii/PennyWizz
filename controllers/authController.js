const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const auth = express.Router();

const db = require('../db/dbConfig');
const { authLimiter } = require('../middleware/security');
const { logger, securityLogger } = require('../middleware/logger');
const { validateRequest } = require('../middleware/security');
const Joi = require('joi');

// Validation schemas
const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(8).pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#\$%\^&\*])')).required(),
  firstName: Joi.string().min(2).max(50).required(),
  lastName: Joi.string().min(2).max(50).required(),
  phone: Joi.string().pattern(/^\+?[\d\s-()]+$/).optional(),
  dietaryPreferences: Joi.array().items(Joi.string()).optional(),
  location: Joi.object({
    latitude: Joi.number().min(-90).max(90).optional(),
    longitude: Joi.number().min(-180).max(180).optional(),
    zipCode: Joi.string().optional()
  }).optional()
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required()
});

// Generate JWT tokens
const generateTokens = (user) => {
  const accessToken = jwt.sign(
    { 
      uid: user.shopper_firebase_uid,
      email: user.shopper_email,
      role: user.role || 'user'
    },
    process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );

  const refreshToken = jwt.sign(
    { 
      uid: user.shopper_firebase_uid,
      type: 'refresh'
    },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );

  return { accessToken, refreshToken };
};

// Register new user
auth.post('/register', authLimiter, validateRequest(registerSchema), async (req, res) => {
  try {
    const { email, password, firstName, lastName, phone, dietaryPreferences, location } = req.body;

    // Check if user already exists
    const existingUser = await db.oneOrNone(
      'SELECT * FROM shopper WHERE shopper_email = $1',
      [email]
    );

    if (existingUser) {
      return res.status(409).json({ error: 'User already exists with this email' });
    }

    // Hash password
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Generate Firebase UID (simulating Firebase)
    const firebaseUid = uuidv4();

    // Insert new user
    const newUser = await db.one(`
      INSERT INTO shopper (
        shopper_firebase_uid, 
        shopper_email, 
        shopper_first_name, 
        shopper_last_name,
        password_hash,
        phone,
        dietary_preferences,
        location_latitude,
        location_longitude,
        location_zipcode,
        created_at,
        updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
      RETURNING *
    `, [
      firebaseUid, 
      email, 
      firstName, 
      lastName, 
      hashedPassword,
      phone || null,
      dietaryPreferences || [],
      location?.latitude || null,
      location?.longitude || null,
      location?.zipCode || null
    ]);

    // Generate tokens
    const tokens = generateTokens(newUser);

    // Store refresh token
    await db.none(
      'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [firebaseUid, tokens.refreshToken, new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)]
    );

    logger.info(`New user registered: ${email}`);
    
    res.status(201).json({
      message: 'User registered successfully',
      user: {
        uid: newUser.shopper_firebase_uid,
        email: newUser.shopper_email,
        firstName: newUser.shopper_first_name,
        lastName: newUser.shopper_last_name
      },
      tokens
    });

  } catch (error) {
    logger.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Login user
auth.post('/login', authLimiter, validateRequest(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user
    const user = await db.oneOrNone(`
      SELECT * FROM shopper WHERE shopper_email = $1
    `, [email]);

    if (!user) {
      securityLogger('failed_login', { email, reason: 'user_not_found' });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      securityLogger('failed_login', { email, reason: 'invalid_password' });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate tokens
    const tokens = generateTokens(user);

    // Store refresh token
    await db.none(
      'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [user.shopper_firebase_uid, tokens.refreshToken, new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)]
    );

    // Update last login
    await db.none(
      'UPDATE shopper SET last_login = NOW() WHERE shopper_firebase_uid = $1',
      [user.shopper_firebase_uid]
    );

    logger.info(`User logged in: ${email}`);
    
    res.json({
      message: 'Login successful',
      user: {
        uid: user.shopper_firebase_uid,
        email: user.shopper_email,
        firstName: user.shopper_first_name,
        lastName: user.shopper_last_name
      },
      tokens
    });

  } catch (error) {
    logger.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Refresh token
auth.post('/refresh', validateRequest(refreshTokenSchema), async (req, res) => {
  try {
    const { refreshToken } = req.body;

    // Verify refresh token
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    
    // Check if token exists in database
    const tokenRecord = await db.oneOrNone(
      'SELECT * FROM refresh_tokens WHERE token = $1 AND expires_at > NOW()',
      [refreshToken]
    );

    if (!tokenRecord) {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    // Get user
    const user = await db.one(
      'SELECT * FROM shopper WHERE shopper_firebase_uid = $1',
      [decoded.uid]
    );

    // Generate new tokens
    const tokens = generateTokens(user);

    // Remove old refresh token and store new one
    await db.none('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
    await db.none(
      'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [user.shopper_firebase_uid, tokens.refreshToken, new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)]
    );

    res.json({ tokens });

  } catch (error) {
    logger.error('Token refresh error:', error);
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

// Logout
auth.post('/logout', async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (refreshToken) {
      // Remove refresh token from database
      await db.none('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
    }

    res.json({ message: 'Logout successful' });

  } catch (error) {
    logger.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

// Get current user profile
auth.get('/profile', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Access denied' });
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await db.one(`
      SELECT 
        shopper_firebase_uid,
        shopper_email,
        shopper_first_name,
        shopper_last_name,
        phone,
        dietary_preferences,
        location_latitude,
        location_longitude,
        location_zipcode,
        created_at,
        last_login
      FROM shopper 
      WHERE shopper_firebase_uid = $1
    `, [decoded.uid]);

    res.json({ user });

  } catch (error) {
    logger.error('Profile fetch error:', error);
    res.status(401).json({ error: 'Invalid token' });
  }
});

// Update user profile
auth.put('/profile', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Access denied' });
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const { firstName, lastName, phone, dietaryPreferences, location } = req.body;

    const updatedUser = await db.one(`
      UPDATE shopper 
      SET 
        shopper_first_name = COALESCE($1, shopper_first_name),
        shopper_last_name = COALESCE($2, shopper_last_name),
        phone = COALESCE($3, phone),
        dietary_preferences = COALESCE($4, dietary_preferences),
        location_latitude = COALESCE($5, location_latitude),
        location_longitude = COALESCE($6, location_longitude),
        location_zipcode = COALESCE($7, location_zipcode),
        updated_at = NOW()
      WHERE shopper_firebase_uid = $8
      RETURNING *
    `, [firstName, lastName, phone, dietaryPreferences, location?.latitude, location?.longitude, location?.zipCode, decoded.uid]);

    res.json({ 
      message: 'Profile updated successfully',
      user: updatedUser 
    });

  } catch (error) {
    logger.error('Profile update error:', error);
    res.status(500).json({ error: 'Profile update failed' });
  }
});

// Change password
auth.put('/change-password', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Access denied' });
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const { currentPassword, newPassword } = req.body;

    // Get current user
    const user = await db.one(
      'SELECT * FROM shopper WHERE shopper_firebase_uid = $1',
      [decoded.uid]
    );

    // Verify current password
    const isValidPassword = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isValidPassword) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    // Hash new password
    const saltRounds = 12;
    const hashedNewPassword = await bcrypt.hash(newPassword, saltRounds);

    // Update password
    await db.none(
      'UPDATE shopper SET password_hash = $1, updated_at = NOW() WHERE shopper_firebase_uid = $2',
      [hashedNewPassword, decoded.uid]
    );

    // Invalidate all refresh tokens
    await db.none(
      'DELETE FROM refresh_tokens WHERE user_id = $1',
      [decoded.uid]
    );

    res.json({ message: 'Password changed successfully' });

  } catch (error) {
    logger.error('Password change error:', error);
    res.status(500).json({ error: 'Password change failed' });
  }
});

module.exports = auth;
