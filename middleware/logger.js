const winston = require('winston');
const path = require('path');

// Define log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Define colors for each level
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'white',
};

// Tell winston that you want to link the colors
winston.addColors(colors);

// Define which level to log based on environment
const level = () => {
  const env = process.env.NODE_ENV || 'development';
  const isDevelopment = env === 'development';
  return isDevelopment ? 'debug' : 'warn';
};

// Define format for logs
const format = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  winston.format.colorize({ all: true }),
  winston.format.printf(
    (info) => `${info.timestamp} ${info.level}: ${info.message}`,
  ),
);

// Define transports
const transports = [
  // Console transport
  new winston.transports.Console(),
  
  // File transport for errors
  new winston.transports.File({
    filename: path.join(__dirname, '../logs/error.log'),
    level: 'error',
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.json()
    )
  }),
  
  // File transport for all logs
  new winston.transports.File({
    filename: path.join(__dirname, '../logs/combined.log'),
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.json()
    )
  }),
];

// Create the logger
const logger = winston.createLogger({
  level: level(),
  levels,
  format,
  transports,
});

// HTTP request logger middleware
const httpLogger = (req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    const logMessage = `${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`;
    
    if (res.statusCode >= 400) {
      logger.error(logMessage);
    } else {
      logger.http(logMessage);
    }
  });
  
  next();
};

// Error logger
const errorLogger = (error, req, res, next) => {
  logger.error({
    message: error.message,
    stack: error.stack,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    timestamp: new Date().toISOString()
  });
  
  next(error);
};

// API response logger
const apiLogger = (req, res, next) => {
  const originalSend = res.json;
  
  res.json = function(data) {
    logger.info({
      endpoint: req.originalUrl,
      method: req.method,
      statusCode: res.statusCode,
      responseTime: Date.now() - req.startTime,
      userAgent: req.get('User-Agent'),
      ip: req.ip
    });
    
    return originalSend.call(this, data);
  };
  
  req.startTime = Date.now();
  next();
};

// Performance logger
const performanceLogger = (req, res, next) => {
  const start = process.hrtime();
  
  res.on('finish', () => {
    const [seconds, nanoseconds] = process.hrtime(start);
    const duration = seconds * 1000 + nanoseconds / 1000000;
    
    if (duration > 1000) { // Log slow requests (>1s)
      logger.warn({
        message: 'Slow request detected',
        endpoint: req.originalUrl,
        method: req.method,
        duration: `${duration.toFixed(2)}ms`,
        timestamp: new Date().toISOString()
      });
    }
  });
  
  next();
};

// Database query logger
const dbLogger = (query, params, duration) => {
  if (duration > 100) { // Log slow queries (>100ms)
    logger.warn({
      message: 'Slow database query',
      query: query.substring(0, 200) + (query.length > 200 ? '...' : ''),
      params: params,
      duration: `${duration.toFixed(2)}ms`,
      timestamp: new Date().toISOString()
    });
  }
};

// Security event logger
const securityLogger = (event, details) => {
  logger.warn({
    message: 'Security event detected',
    event,
    details,
    timestamp: new Date().toISOString()
  });
};

module.exports = {
  logger,
  httpLogger,
  errorLogger,
  apiLogger,
  performanceLogger,
  dbLogger,
  securityLogger
};
