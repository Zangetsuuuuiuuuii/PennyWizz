const NodeCache = require('node-cache');
const redis = require('redis');

// In-memory cache for development
const memoryCache = new NodeCache({ 
  stdTTL: 600, // 10 minutes default
  checkperiod: 120, // Check for expired keys every 2 minutes
  useClones: false
});

// Redis client for production
let redisClient = null;

const initRedis = async () => {
  try {
    redisClient = redis.createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379'
    });
    
    redisClient.on('error', (err) => {
      console.log('Redis Client Error', err);
    });
    
    await redisClient.connect();
    console.log('Redis connected successfully');
  } catch (error) {
    console.log('Redis connection failed, using memory cache:', error.message);
  }
};

// Cache middleware
const cache = (duration = 600) => {
  return async (req, res, next) => {
    const key = `cache:${req.originalUrl || req.url}`;
    
    try {
      let cachedData = null;
      
      // Try Redis first, fallback to memory cache
      if (redisClient && redisClient.isReady) {
        cachedData = await redisClient.get(key);
        if (cachedData) {
          cachedData = JSON.parse(cachedData);
        }
      } else {
        cachedData = memoryCache.get(key);
      }
      
      if (cachedData) {
        return res.json({
          ...cachedData,
          cached: true,
          timestamp: new Date().toISOString()
        });
      }
      
      // Store original send method
      const originalSend = res.json;
      
      // Override send method to cache response
      res.json = function(data) {
        const cacheData = {
          ...data,
          cached: false,
          timestamp: new Date().toISOString()
        };
        
        // Cache the response
        if (redisClient && redisClient.isReady) {
          redisClient.setEx(key, duration, JSON.stringify(cacheData));
        } else {
          memoryCache.set(key, cacheData, duration);
        }
        
        // Call original send method
        return originalSend.call(this, data);
      };
      
      next();
    } catch (error) {
      console.error('Cache middleware error:', error);
      next();
    }
  };
};

// Clear cache by pattern
const clearCache = async (pattern = '*') => {
  try {
    if (redisClient && redisClient.isReady) {
      const keys = await redisClient.keys(pattern);
      if (keys.length > 0) {
        await redisClient.del(keys);
      }
    } else {
      memoryCache.flushAll();
    }
    return true;
  } catch (error) {
    console.error('Clear cache error:', error);
    return false;
  }
};

// Cache statistics
const getCacheStats = () => {
  if (redisClient && redisClient.isReady) {
    return { type: 'redis', status: 'connected' };
  } else {
    return {
      type: 'memory',
      status: 'active',
      keys: memoryCache.keys().length,
      stats: memoryCache.getStats()
    };
  }
};

// Warm up cache with frequently accessed data
const warmCache = async () => {
  try {
    // Cache popular products
    const popularProducts = await require('../queries/productQuery').getPopularProducts();
    if (popularProducts && popularProducts.length > 0) {
      const key = 'cache:/products/popular';
      const data = {
        data: popularProducts,
        cached: false,
        timestamp: new Date().toISOString()
      };
      
      if (redisClient && redisClient.isReady) {
        await redisClient.setEx(key, 1800, JSON.stringify(data)); // 30 minutes
      } else {
        memoryCache.set(key, data, 1800);
      }
    }
    
    // Cache store locations
    const stores = await require('../queries/storeQuery').getAllStores();
    if (stores && stores.length > 0) {
      const key = 'cache:/stores';
      const data = {
        data: stores,
        cached: false,
        timestamp: new Date().toISOString()
      };
      
      if (redisClient && redisClient.isReady) {
        await redisClient.setEx(key, 3600, JSON.stringify(data)); // 1 hour
      } else {
        memoryCache.set(key, data, 3600);
      }
    }
    
    console.log('Cache warmed up successfully');
  } catch (error) {
    console.error('Cache warm up error:', error);
  }
};

module.exports = {
  initRedis,
  cache,
  clearCache,
  getCacheStats,
  warmCache,
  memoryCache,
  redisClient
};
