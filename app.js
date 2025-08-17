// Dependencies
const express = require("express");
const cors = require("cors");
const compression = require("compression");
const morgan = require("morgan");

// Import middleware
const { 
  apiLimiter, 
  authLimiter, 
  searchLimiter, 
  corsOptions, 
  helmetConfig, 
  sanitizeInput 
} = require("./middleware/security");

const { 
  httpLogger, 
  errorLogger, 
  apiLogger, 
  performanceLogger 
} = require("./middleware/logger");

const { initRedis, warmCache } = require("./middleware/cache");

// Import controllers
const storeController = require("./controllers/storeController");
const productController = require("./controllers/productController");
const shopperController = require("./controllers/shopperController");
const reviewController = require("./controllers/reviewController");
const favoriteController = require("./controllers/favoriteController");
const comparisonController = require("./controllers/store_productController");
const savingController = require("./controllers/savingsController");
const locationController = require("./controllers/locationController");
const authController = require("./controllers/authController");
const searchController = require("./controllers/searchController");
const analyticsController = require("./controllers/analyticsController");
const { notification } = require("./controllers/notificationController");

// Import Swagger documentation
const swaggerJsdoc = require("swagger-jsdoc");
const swaggerUi = require("swagger-ui-express");

//Configurations
const app = express();

// Initialize Redis and cache
initRedis().then(() => {
  warmCache();
});

// Swagger configuration
const swaggerOptions = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "SmartCart API",
      version: "2.0.0",
      description: "Advanced grocery price comparison API with enhanced features",
      contact: {
        name: "SmartCart Team",
        email: "support@smartcart.com"
      }
    },
    servers: [
      {
        url: process.env.NODE_ENV === 'production' 
          ? 'https://smartcart-api.herokuapp.com' 
          : 'http://localhost:4444',
        description: process.env.NODE_ENV === 'production' ? 'Production server' : 'Development server'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT"
        }
      }
    }
  },
  apis: ["./controllers/*.js", "./app.js"]
};

const specs = swaggerJsdoc(swaggerOptions);

//Middleware
app.use(helmetConfig);
app.use(cors(corsOptions));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
app.use(morgan('combined'));
app.use(httpLogger);
app.use(apiLogger);
app.use(performanceLogger);

// Input sanitization
app.use(sanitizeInput);

// API Documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: "SmartCart API Documentation"
}));

// Health check endpoint
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// Welcome endpoint
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to SmartCart API v2.0",
    version: "2.0.0",
    features: [
      "Advanced product search with filters",
      "Real-time price comparison",
      "User authentication & authorization",
      "Personalized recommendations",
      "Price alerts & notifications",
      "Analytics & insights",
      "Caching & performance optimization",
      "Comprehensive API documentation"
    ],
    documentation: "/api-docs",
    health: "/health"
  });
});

// Apply rate limiting to different route groups
app.use("/auth", authLimiter);
app.use("/search", searchLimiter);
app.use("/api", apiLimiter);

//Routes
app.use("/auth", authController);
app.use("/api/stores", storeController);
app.use("/api/products", productController);
app.use("/api/shoppers", shopperController);
app.use("/api/reviews", reviewController);
app.use("/api/compare-prices", comparisonController);
app.use("/api/favorites", favoriteController);
app.use("/api/savings", savingController);
app.use("/api/locations", locationController);
app.use("/api/search", searchController);
app.use("/api/analytics", analyticsController);
app.use("/api/notifications", notification);

// Legacy routes (for backward compatibility)
app.use("/stores", storeController);
app.use("/products", productController);
app.use("/shoppers", shopperController);
app.use("/reviews", reviewController);
app.use("/compare-prices", comparisonController);
app.use("/favorites", favoriteController);
app.use("/savings", savingController);
app.use("/locations", locationController);

// Error handling middleware
app.use(errorLogger);

// 404 handler
app.get("*", (req, res) => {
  res.status(404).json({
    error: "Endpoint not found",
    message: "The requested endpoint does not exist",
    availableEndpoints: [
      "/api-docs",
      "/health",
      "/auth/*",
      "/api/*"
    ]
  });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  
  res.status(error.status || 500).json({
    error: "Internal server error",
    message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong',
    ...(process.env.NODE_ENV === 'development' && { stack: error.stack })
  });
});

module.exports = app;
