const express = require('express');
const analytics = express.Router();
const { auth, requireRole } = require('../middleware/auth');
const { cache } = require('../middleware/cache');
const { logger } = require('../middleware/logger');
const db = require('../db/dbConfig');

// Get overall platform statistics
analytics.get('/overview', auth, requireRole(['admin', 'analyst']), cache(1800), async (req, res) => {
  try {
    const stats = await db.one(`
      SELECT 
        (SELECT COUNT(*) FROM shopper) as total_users,
        (SELECT COUNT(*) FROM product) as total_products,
        (SELECT COUNT(*) FROM store) as total_stores,
        (SELECT COUNT(*) FROM review) as total_reviews,
        (SELECT COUNT(*) FROM favorite) as total_favorites,
        (SELECT COUNT(*) FROM saving) as total_savings,
        (SELECT COALESCE(SUM(saving_total), 0) FROM saving) as total_savings_amount,
        (SELECT COUNT(*) FROM shopper WHERE created_at >= NOW() - INTERVAL '30 days') as new_users_30d,
        (SELECT COUNT(*) FROM review WHERE review_timestamp >= NOW() - INTERVAL '30 days') as new_reviews_30d
    `);

    res.json({
      overview: stats,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Analytics overview error:', error);
    res.status(500).json({ error: 'Failed to get analytics overview' });
  }
});

// Get user engagement metrics
analytics.get('/engagement', auth, requireRole(['admin', 'analyst']), cache(3600), async (req, res) => {
  try {
    const { period = '30' } = req.query;

    const engagement = await db.one(`
      SELECT 
        (SELECT COUNT(DISTINCT shopper_firebase_uid) FROM review WHERE review_timestamp >= NOW() - INTERVAL '${period} days') as active_reviewers,
        (SELECT COUNT(DISTINCT shopper_firebase_uid) FROM favorite WHERE created_at >= NOW() - INTERVAL '${period} days') as active_favoriters,
        (SELECT COUNT(DISTINCT shopper_firebase_uid) FROM saving WHERE saving_timestamp >= NOW() - INTERVAL '${period} days') as active_savers,
        (SELECT COUNT(DISTINCT shopper_firebase_uid) FROM search_logs WHERE created_at >= NOW() - INTERVAL '${period} days') as active_searchers,
        (SELECT COUNT(*) FROM review WHERE review_timestamp >= NOW() - INTERVAL '${period} days') as total_reviews_period,
        (SELECT COUNT(*) FROM favorite WHERE created_at >= NOW() - INTERVAL '${period} days') as total_favorites_period,
        (SELECT COUNT(*) FROM saving WHERE saving_timestamp >= NOW() - INTERVAL '${period} days') as total_savings_period,
        (SELECT COUNT(*) FROM search_logs WHERE created_at >= NOW() - INTERVAL '${period} days') as total_searches_period
    `);

    res.json({
      engagement,
      period: `${period} days`,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Engagement analytics error:', error);
    res.status(500).json({ error: 'Failed to get engagement metrics' });
  }
});

// Get popular products analytics
analytics.get('/products/popular', auth, requireRole(['admin', 'analyst']), cache(1800), async (req, res) => {
  try {
    const { limit = 10, period = '30' } = req.query;

    const popularProducts = await db.any(`
      SELECT 
        p.product_id,
        p.product_name,
        p.product_category,
        p.product_brand,
        COUNT(f.shopper_firebase_uid) as favorite_count,
        COUNT(r.review_id) as review_count,
        COALESCE(AVG(r.review_rating), 0) as avg_rating,
        COUNT(sl.search_id) as search_count
      FROM product p
      LEFT JOIN favorite f ON p.product_id = f.product_id
      LEFT JOIN review r ON p.product_id = r.product_id
      LEFT JOIN search_logs sl ON sl.search_term ILIKE '%' || p.product_name || '%'
      WHERE (f.created_at >= NOW() - INTERVAL '${period} days' OR f.created_at IS NULL)
        AND (r.review_timestamp >= NOW() - INTERVAL '${period} days' OR r.review_timestamp IS NULL)
        AND (sl.created_at >= NOW() - INTERVAL '${period} days' OR sl.created_at IS NULL)
      GROUP BY p.product_id, p.product_name, p.product_category, p.product_brand
      ORDER BY favorite_count DESC, review_count DESC
      LIMIT $1
    `, [parseInt(limit)]);

    res.json({
      popularProducts,
      period: `${period} days`,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Popular products analytics error:', error);
    res.status(500).json({ error: 'Failed to get popular products' });
  }
});

// Get store performance analytics
analytics.get('/stores/performance', auth, requireRole(['admin', 'analyst']), cache(1800), async (req, res) => {
  try {
    const { limit = 10, period = '30' } = req.query;

    const storePerformance = await db.any(`
      SELECT 
        s.store_id,
        s.store_name,
        s.store_city,
        s.store_state,
        COUNT(r.review_id) as review_count,
        COALESCE(AVG(r.review_rating), 0) as avg_rating,
        COUNT(DISTINCT sp.product_id) as product_count,
        COUNT(DISTINCT f.shopper_firebase_uid) as customer_count,
        COALESCE(SUM(sav.saving_per_trip), 0) as total_savings
      FROM store s
      LEFT JOIN review r ON s.store_id = r.store_id AND r.review_timestamp >= NOW() - INTERVAL '${period} days'
      LEFT JOIN store_product sp ON s.store_id = sp.store_id
      LEFT JOIN favorite f ON sp.product_id = f.product_id AND f.created_at >= NOW() - INTERVAL '${period} days'
      LEFT JOIN saving sav ON s.store_name = sav.store_name AND sav.saving_timestamp >= NOW() - INTERVAL '${period} days'
      GROUP BY s.store_id, s.store_name, s.store_city, s.store_state
      ORDER BY review_count DESC, avg_rating DESC
      LIMIT $1
    `, [parseInt(limit)]);

    res.json({
      storePerformance,
      period: `${period} days`,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Store performance analytics error:', error);
    res.status(500).json({ error: 'Failed to get store performance' });
  }
});

// Get price comparison analytics
analytics.get('/pricing/analysis', auth, requireRole(['admin', 'analyst']), cache(3600), async (req, res) => {
  try {
    const priceAnalysis = await db.any(`
      SELECT 
        p.product_category,
        COUNT(DISTINCT p.product_id) as product_count,
        AVG(sp.product_price) as avg_price,
        MIN(sp.product_price) as min_price,
        MAX(sp.product_price) as max_price,
        STDDEV(sp.product_price) as price_stddev,
        AVG(sp.product_discount) as avg_discount,
        COUNT(CASE WHEN sp.product_discount > 0 THEN 1 END) as discounted_products
      FROM product p
      JOIN store_product sp ON p.product_id = sp.product_id
      GROUP BY p.product_category
      ORDER BY avg_price DESC
    `);

    // Price variation by store
    const storePriceVariation = await db.any(`
      SELECT 
        s.store_name,
        s.store_city,
        COUNT(DISTINCT sp.product_id) as product_count,
        AVG(sp.product_price) as avg_price,
        STDDEV(sp.product_price) as price_stddev,
        AVG(sp.product_discount) as avg_discount
      FROM store s
      JOIN store_product sp ON s.store_id = sp.store_id
      GROUP BY s.store_id, s.store_name, s.store_city
      HAVING COUNT(DISTINCT sp.product_id) > 10
      ORDER BY avg_price DESC
      LIMIT 20
    `);

    res.json({
      priceAnalysis,
      storePriceVariation,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Price analysis error:', error);
    res.status(500).json({ error: 'Failed to get price analysis' });
  }
});

// Get user behavior analytics
analytics.get('/users/behavior', auth, requireRole(['admin', 'analyst']), cache(1800), async (req, res) => {
  try {
    const { period = '30' } = req.query;

    // User activity patterns
    const userActivity = await db.any(`
      SELECT 
        DATE_TRUNC('day', review_timestamp) as activity_date,
        COUNT(DISTINCT shopper_firebase_uid) as active_users,
        COUNT(*) as total_activities
      FROM review
      WHERE review_timestamp >= NOW() - INTERVAL '${period} days'
      GROUP BY DATE_TRUNC('day', review_timestamp)
      ORDER BY activity_date DESC
      LIMIT 30
    `);

    // User preferences
    const userPreferences = await db.any(`
      SELECT 
        p.product_category,
        COUNT(DISTINCT f.shopper_firebase_uid) as user_count,
        COUNT(f.product_id) as favorite_count
      FROM favorite f
      JOIN product p ON f.product_id = p.product_id
      WHERE f.created_at >= NOW() - INTERVAL '${period} days'
      GROUP BY p.product_category
      ORDER BY user_count DESC
      LIMIT 10
    `);

    // User retention
    const userRetention = await db.one(`
      SELECT 
        (SELECT COUNT(DISTINCT shopper_firebase_uid) FROM review WHERE review_timestamp >= NOW() - INTERVAL '7 days') as active_7d,
        (SELECT COUNT(DISTINCT shopper_firebase_uid) FROM review WHERE review_timestamp >= NOW() - INTERVAL '30 days') as active_30d,
        (SELECT COUNT(DISTINCT shopper_firebase_uid) FROM review WHERE review_timestamp >= NOW() - INTERVAL '90 days') as active_90d
    `);

    res.json({
      userActivity,
      userPreferences,
      userRetention,
      period: `${period} days`,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('User behavior analytics error:', error);
    res.status(500).json({ error: 'Failed to get user behavior analytics' });
  }
});

// Get search analytics
analytics.get('/search/trends', auth, requireRole(['admin', 'analyst']), cache(1800), async (req, res) => {
  try {
    const { period = '30' } = req.query;

    // Popular search terms
    const popularSearches = await db.any(`
      SELECT 
        search_term,
        COUNT(*) as search_count,
        COUNT(DISTINCT DATE_TRUNC('day', created_at)) as days_searched
      FROM search_logs
      WHERE created_at >= NOW() - INTERVAL '${period} days'
      GROUP BY search_term
      ORDER BY search_count DESC
      LIMIT 20
    `);

    // Search trends over time
    const searchTrends = await db.any(`
      SELECT 
        DATE_TRUNC('day', created_at) as search_date,
        COUNT(*) as total_searches,
        COUNT(DISTINCT search_term) as unique_terms
      FROM search_logs
      WHERE created_at >= NOW() - INTERVAL '${period} days'
      GROUP BY DATE_TRUNC('day', created_at)
      ORDER BY search_date DESC
      LIMIT 30
    `);

    // Search categories
    const searchCategories = await db.any(`
      SELECT 
        CASE 
          WHEN search_term ILIKE '%organic%' OR search_term ILIKE '%natural%' THEN 'Health & Wellness'
          WHEN search_term ILIKE '%meat%' OR search_term ILIKE '%chicken%' OR search_term ILIKE '%beef%' THEN 'Meat & Protein'
          WHEN search_term ILIKE '%fruit%' OR search_term ILIKE '%vegetable%' OR search_term ILIKE '%produce%' THEN 'Fresh Produce'
          WHEN search_term ILIKE '%dairy%' OR search_term ILIKE '%milk%' OR search_term ILIKE '%cheese%' THEN 'Dairy'
          WHEN search_term ILIKE '%bread%' OR search_term ILIKE '%bakery%' THEN 'Bakery'
          ELSE 'Other'
        END as category,
        COUNT(*) as search_count
      FROM search_logs
      WHERE created_at >= NOW() - INTERVAL '${period} days'
      GROUP BY category
      ORDER BY search_count DESC
    `);

    res.json({
      popularSearches,
      searchTrends,
      searchCategories,
      period: `${period} days`,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Search analytics error:', error);
    res.status(500).json({ error: 'Failed to get search analytics' });
  }
});

// Get savings analytics
analytics.get('/savings/insights', auth, requireRole(['admin', 'analyst']), cache(1800), async (req, res) => {
  try {
    const { period = '30' } = req.query;

    // Total savings overview
    const savingsOverview = await db.one(`
      SELECT 
        COUNT(*) as total_savings_records,
        COALESCE(SUM(saving_total), 0) as total_savings_amount,
        COALESCE(AVG(saving_per_trip), 0) as avg_savings_per_trip,
        COUNT(DISTINCT shopper_firebase_uid) as unique_savers,
        COUNT(DISTINCT store_name) as stores_with_savings
      FROM saving
      WHERE saving_timestamp >= NOW() - INTERVAL '${period} days'
    `);

    // Top saving stores
    const topSavingStores = await db.any(`
      SELECT 
        store_name,
        COUNT(*) as savings_count,
        COALESCE(SUM(saving_total), 0) as total_savings,
        COALESCE(AVG(saving_per_trip), 0) as avg_savings_per_trip
      FROM saving
      WHERE saving_timestamp >= NOW() - INTERVAL '${period} days'
      GROUP BY store_name
      ORDER BY total_savings DESC
      LIMIT 10
    `);

    // Savings over time
    const savingsOverTime = await db.any(`
      SELECT 
        DATE_TRUNC('day', saving_timestamp) as savings_date,
        COUNT(*) as savings_count,
        COALESCE(SUM(saving_total), 0) as daily_savings
      FROM saving
      WHERE saving_timestamp >= NOW() - INTERVAL '${period} days'
      GROUP BY DATE_TRUNC('day', saving_timestamp)
      ORDER BY savings_date DESC
      LIMIT 30
    `);

    res.json({
      savingsOverview,
      topSavingStores,
      savingsOverTime,
      period: `${period} days`,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Savings analytics error:', error);
    res.status(500).json({ error: 'Failed to get savings analytics' });
  }
});

// Export analytics data
analytics.get('/export/:type', auth, requireRole(['admin']), async (req, res) => {
  try {
    const { type } = req.params;
    const { format = 'json', period = '30' } = req.query;

    let data;
    let filename;

    switch (type) {
      case 'products':
        data = await db.any(`
          SELECT p.*, COUNT(f.shopper_firebase_uid) as favorite_count, 
                 COUNT(r.review_id) as review_count, AVG(r.review_rating) as avg_rating
          FROM product p
          LEFT JOIN favorite f ON p.product_id = f.product_id
          LEFT JOIN review r ON p.product_id = r.product_id
          GROUP BY p.product_id
        `);
        filename = 'products_analytics';
        break;

      case 'stores':
        data = await db.any(`
          SELECT s.*, COUNT(r.review_id) as review_count, AVG(r.review_rating) as avg_rating,
                 COUNT(DISTINCT sp.product_id) as product_count
          FROM store s
          LEFT JOIN review r ON s.store_id = r.store_id
          LEFT JOIN store_product sp ON s.store_id = sp.store_id
          GROUP BY s.store_id
        `);
        filename = 'stores_analytics';
        break;

      case 'users':
        data = await db.any(`
          SELECT s.*, COUNT(r.review_id) as review_count, COUNT(f.product_id) as favorite_count,
                 COUNT(sav.saving_id) as savings_count, COALESCE(SUM(sav.saving_total), 0) as total_savings
          FROM shopper s
          LEFT JOIN review r ON s.shopper_firebase_uid = r.shopper_firebase_uid
          LEFT JOIN favorite f ON s.shopper_firebase_uid = f.shopper_firebase_uid
          LEFT JOIN saving sav ON s.shopper_firebase_uid = sav.shopper_firebase_uid
          GROUP BY s.shopper_firebase_uid
        `);
        filename = 'users_analytics';
        break;

      default:
        return res.status(400).json({ error: 'Invalid export type' });
    }

    if (format === 'csv') {
      // Convert to CSV format
      const csv = convertToCSV(data);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}_${period}d.csv"`);
      res.send(csv);
    } else {
      res.json({
        data,
        exportInfo: {
          type,
          format,
          period: `${period} days`,
          timestamp: new Date().toISOString(),
          recordCount: data.length
        }
      });
    }

  } catch (error) {
    logger.error('Analytics export error:', error);
    res.status(500).json({ error: 'Export failed' });
  }
});

// Helper function to convert data to CSV
const convertToCSV = (data) => {
  if (!data || data.length === 0) return '';
  
  const headers = Object.keys(data[0]);
  const csvRows = [headers.join(',')];
  
  for (const row of data) {
    const values = headers.map(header => {
      const value = row[header];
      return typeof value === 'string' ? `"${value.replace(/"/g, '""')}"` : value;
    });
    csvRows.push(values.join(','));
  }
  
  return csvRows.join('\n');
};

module.exports = analytics;
