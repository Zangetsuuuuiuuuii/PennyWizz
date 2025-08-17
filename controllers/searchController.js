const express = require('express');
const search = express.Router();
const { searchLimiter } = require('../middleware/security');
const { cache } = require('../middleware/cache');
const { logger } = require('../middleware/logger');
const db = require('../db/dbConfig');

// Advanced product search with filters
search.get('/products', searchLimiter, cache(300), async (req, res) => {
  try {
    const {
      q, // search query
      category,
      minPrice,
      maxPrice,
      store,
      dietary,
      sortBy = 'relevance',
      sortOrder = 'asc',
      page = 1,
      limit = 20,
      location,
      radius = 10 // miles
    } = req.query;

    let query = `
      SELECT DISTINCT
        p.product_id,
        p.product_name,
        p.product_image,
        p.product_description,
        p.product_category,
        p.product_brand,
        p.product_weight,
        p.product_unit,
        sp.product_price,
        sp.product_discount,
        s.store_id,
        s.store_name,
        s.store_address,
        s.store_city,
        s.store_state,
        s.store_latitude,
        s.store_longitude,
        s.store_accepts_EBT,
        s.store_hours,
        s.store_phone_number,
        COALESCE(AVG(r.review_rating), 0) as avg_rating,
        COUNT(r.review_id) as review_count
      FROM product p
      LEFT JOIN store_product sp ON p.product_id = sp.product_id
      LEFT JOIN store s ON sp.store_id = s.store_id
      LEFT JOIN review r ON s.store_id = r.store_id
      WHERE 1=1
    `;

    const params = [];
    let paramIndex = 1;

    // Search query
    if (q) {
      query += ` AND (
        p.product_name ILIKE $${paramIndex} OR 
        p.product_description ILIKE $${paramIndex} OR 
        p.product_brand ILIKE $${paramIndex} OR
        p.product_category ILIKE $${paramIndex}
      )`;
      params.push(`%${q}%`);
      paramIndex++;
    }

    // Category filter
    if (category) {
      query += ` AND p.product_category = $${paramIndex}`;
      params.push(category);
      paramIndex++;
    }

    // Price range
    if (minPrice) {
      query += ` AND sp.product_price >= $${paramIndex}`;
      params.push(parseFloat(minPrice));
      paramIndex++;
    }

    if (maxPrice) {
      query += ` AND sp.product_price <= $${paramIndex}`;
      params.push(parseFloat(maxPrice));
      paramIndex++;
    }

    // Store filter
    if (store) {
      query += ` AND s.store_id = $${paramIndex}`;
      params.push(parseInt(store));
      paramIndex++;
    }

    // Dietary preferences
    if (dietary) {
      const dietaryArray = dietary.split(',');
      dietaryArray.forEach((pref, index) => {
        const columnMap = {
          'vegan': 'p.product_is_vegan_friendly',
          'vegetarian': 'p.product_is_vegetarian',
          'gluten-free': 'p.product_is_gluten_free',
          'organic': 'p.product_is_organic',
          'kosher': 'p.product_is_kosher',
          'halal': 'p.product_is_halal',
          'dairy-free': 'p.product_is_dairy_free',
          'nut-free': 'p.product_is_nuts_free',
          'peanut-free': 'p.product_is_peanut_free',
          'egg-free': 'p.product_is_egg_free'
        };

        const column = columnMap[pref.trim().toLowerCase()];
        if (column) {
          query += ` AND ${column} = true`;
        }
      });
    }

    // Location-based search
    if (location) {
      const [lat, lng] = location.split(',').map(coord => parseFloat(coord.trim()));
      if (!isNaN(lat) && !isNaN(lng)) {
        query += ` AND (
          3959 * acos(
            cos(radians($${paramIndex})) * 
            cos(radians(s.store_latitude)) * 
            cos(radians(s.store_longitude) - radians($${paramIndex + 1})) + 
            sin(radians($${paramIndex})) * 
            sin(radians(s.store_latitude))
          )
        ) <= $${paramIndex + 2}`;
        params.push(lat, lng, parseFloat(radius));
        paramIndex += 3;
      }
    }

    // Group by clause
    query += ` GROUP BY p.product_id, p.product_name, p.product_image, p.product_description, 
              p.product_category, p.product_brand, p.product_weight, p.product_unit, 
              sp.product_price, sp.product_discount, s.store_id, s.store_name, 
              s.store_address, s.store_city, s.store_state, s.store_latitude, 
              s.store_longitude, s.store_accepts_EBT, s.store_hours, s.store_phone_number`;

    // Sorting
    const sortMap = {
      'price': 'sp.product_price',
      'name': 'p.product_name',
      'rating': 'avg_rating',
      'reviews': 'review_count',
      'discount': 'sp.product_discount',
      'relevance': q ? `ts_rank(to_tsvector('english', p.product_name || ' ' || COALESCE(p.product_description, '')), plainto_tsquery('english', $${paramIndex}))` : 'p.product_name'
    };

    if (sortMap[sortBy]) {
      query += ` ORDER BY ${sortMap[sortBy]} ${sortOrder.toUpperCase()}`;
      if (sortBy === 'relevance' && q) {
        params.push(q);
        paramIndex++;
      }
    }

    // Pagination
    const offset = (parseInt(page) - 1) * parseInt(limit);
    query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(parseInt(limit), offset);

    const results = await db.any(query, params);

    // Get total count for pagination
    let countQuery = `
      SELECT COUNT(DISTINCT p.product_id) as total
      FROM product p
      LEFT JOIN store_product sp ON p.product_id = sp.product_id
      LEFT JOIN store s ON sp.store_id = s.store_id
      WHERE 1=1
    `;

    const countParams = [];
    let countParamIndex = 1;

    // Apply same filters for count
    if (q) {
      countQuery += ` AND (
        p.product_name ILIKE $${countParamIndex} OR 
        p.product_description ILIKE $${countParamIndex} OR 
        p.product_brand ILIKE $${countParamIndex} OR
        p.product_category ILIKE $${countParamIndex}
      )`;
      countParams.push(`%${q}%`);
      countParamIndex++;
    }

    if (category) {
      countQuery += ` AND p.product_category = $${countParamIndex}`;
      countParams.push(category);
      countParamIndex++;
    }

    if (minPrice) {
      countQuery += ` AND sp.product_price >= $${countParamIndex}`;
      countParams.push(parseFloat(minPrice));
      countParamIndex++;
    }

    if (maxPrice) {
      countQuery += ` AND sp.product_price <= $${countParamIndex}`;
      countParams.push(parseFloat(maxPrice));
      countParamIndex++;
    }

    if (store) {
      countQuery += ` AND s.store_id = $${countParamIndex}`;
      countParams.push(parseInt(store));
      countParamIndex++;
    }

    const totalCount = await db.one(countQuery, countParams);

    logger.info(`Search performed: ${q || 'all products'}, results: ${results.length}`);

    res.json({
      products: results,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: parseInt(totalCount.total),
        totalPages: Math.ceil(totalCount.total / parseInt(limit))
      },
      filters: {
        query: q,
        category,
        priceRange: { min: minPrice, max: maxPrice },
        store,
        dietary,
        location,
        radius
      }
    });

  } catch (error) {
    logger.error('Search error:', error);
    res.status(500).json({ error: 'Search failed' });
  }
});

// Store search
search.get('/stores', searchLimiter, cache(600), async (req, res) => {
  try {
    const {
      q,
      city,
      state,
      acceptsEBT,
      location,
      radius = 10,
      sortBy = 'distance',
      page = 1,
      limit = 20
    } = req.query;

    let query = `
      SELECT 
        s.store_id,
        s.store_name,
        s.store_address,
        s.store_city,
        s.store_state,
        s.store_zipCode,
        s.store_latitude,
        s.store_longitude,
        s.store_image,
        s.store_hours,
        s.store_accepts_EBT,
        s.store_phone_number,
        COALESCE(AVG(r.review_rating), 0) as avg_rating,
        COUNT(r.review_id) as review_count,
        COUNT(DISTINCT sp.product_id) as product_count
      FROM store s
      LEFT JOIN review r ON s.store_id = r.store_id
      LEFT JOIN store_product sp ON s.store_id = sp.store_id
      WHERE 1=1
    `;

    const params = [];
    let paramIndex = 1;

    // Search query
    if (q) {
      query += ` AND (
        s.store_name ILIKE $${paramIndex} OR 
        s.store_address ILIKE $${paramIndex} OR 
        s.store_city ILIKE $${paramIndex}
      )`;
      params.push(`%${q}%`);
      paramIndex++;
    }

    // City filter
    if (city) {
      query += ` AND s.store_city ILIKE $${paramIndex}`;
      params.push(`%${city}%`);
      paramIndex++;
    }

    // State filter
    if (state) {
      query += ` AND s.store_state = $${paramIndex}`;
      params.push(state.toUpperCase());
      paramIndex++;
    }

    // EBT filter
    if (acceptsEBT === 'true') {
      query += ` AND s.store_accepts_EBT = true`;
    }

    // Location-based search
    if (location) {
      const [lat, lng] = location.split(',').map(coord => parseFloat(coord.trim()));
      if (!isNaN(lat) && !isNaN(lng)) {
        query += ` AND (
          3959 * acos(
            cos(radians($${paramIndex})) * 
            cos(radians(s.store_latitude)) * 
            cos(radians(s.store_longitude) - radians($${paramIndex + 1})) + 
            sin(radians($${paramIndex})) * 
            sin(radians(s.store_latitude))
          )
        ) <= $${paramIndex + 2}`;
        params.push(lat, lng, parseFloat(radius));
        paramIndex += 3;
      }
    }

    query += ` GROUP BY s.store_id, s.store_name, s.store_address, s.store_city, 
              s.store_state, s.store_zipCode, s.store_latitude, s.store_longitude, 
              s.store_image, s.store_hours, s.store_accepts_EBT, s.store_phone_number`;

    // Sorting
    if (sortBy === 'rating') {
      query += ` ORDER BY avg_rating DESC`;
    } else if (sortBy === 'name') {
      query += ` ORDER BY s.store_name ASC`;
    } else if (sortBy === 'products') {
      query += ` ORDER BY product_count DESC`;
    } else {
      // Default: distance (if location provided) or name
      if (location) {
        query += ` ORDER BY (
          3959 * acos(
            cos(radians($${paramIndex})) * 
            cos(radians(s.store_latitude)) * 
            cos(radians(s.store_longitude) - radians($${paramIndex + 1})) + 
            sin(radians($${paramIndex})) * 
            sin(radians(s.store_latitude))
          )
        ) ASC`;
        const [lat, lng] = location.split(',').map(coord => parseFloat(coord.trim()));
        params.push(lat, lng);
        paramIndex += 2;
      } else {
        query += ` ORDER BY s.store_name ASC`;
      }
    }

    // Pagination
    const offset = (parseInt(page) - 1) * parseInt(limit);
    query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(parseInt(limit), offset);

    const results = await db.any(query, params);

    res.json({
      stores: results,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: results.length
      }
    });

  } catch (error) {
    logger.error('Store search error:', error);
    res.status(500).json({ error: 'Store search failed' });
  }
});

// Autocomplete suggestions
search.get('/suggestions', searchLimiter, cache(1800), async (req, res) => {
  try {
    const { q, type = 'products' } = req.query;

    if (!q || q.length < 2) {
      return res.json({ suggestions: [] });
    }

    let query = '';
    const params = [`%${q}%`];

    if (type === 'products') {
      query = `
        SELECT DISTINCT product_name as suggestion, 'product' as type
        FROM product 
        WHERE product_name ILIKE $1
        ORDER BY 
          CASE WHEN product_name ILIKE $2 THEN 1 ELSE 2 END,
          product_name
        LIMIT 10
      `;
      params.push(`${q}%`);
    } else if (type === 'stores') {
      query = `
        SELECT DISTINCT store_name as suggestion, 'store' as type
        FROM store 
        WHERE store_name ILIKE $1
        ORDER BY 
          CASE WHEN store_name ILIKE $2 THEN 1 ELSE 2 END,
          store_name
        LIMIT 10
      `;
      params.push(`${q}%`);
    } else if (type === 'categories') {
      query = `
        SELECT DISTINCT product_category as suggestion, 'category' as type
        FROM product 
        WHERE product_category ILIKE $1
        ORDER BY 
          CASE WHEN product_category ILIKE $2 THEN 1 ELSE 2 END,
          product_category
        LIMIT 10
      `;
      params.push(`${q}%`);
    }

    const suggestions = await db.any(query, params);

    res.json({ suggestions });

  } catch (error) {
    logger.error('Suggestions error:', error);
    res.status(500).json({ error: 'Suggestions failed' });
  }
});

// Popular searches
search.get('/popular', cache(3600), async (req, res) => {
  try {
    const query = `
      SELECT 
        search_term,
        COUNT(*) as search_count
      FROM search_logs
      WHERE created_at >= NOW() - INTERVAL '7 days'
      GROUP BY search_term
      ORDER BY search_count DESC
      LIMIT 10
    `;

    const popularSearches = await db.any(query);

    res.json({ popularSearches });

  } catch (error) {
    logger.error('Popular searches error:', error);
    res.status(500).json({ error: 'Failed to get popular searches' });
  }
});

// Log search for analytics
const logSearch = async (searchTerm, filters = {}) => {
  try {
    await db.none(`
      INSERT INTO search_logs (search_term, filters, created_at)
      VALUES ($1, $2, NOW())
    `, [searchTerm, JSON.stringify(filters)]);
  } catch (error) {
    logger.error('Failed to log search:', error);
  }
};

module.exports = search;
