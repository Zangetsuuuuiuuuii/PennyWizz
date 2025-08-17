# SmartCart API v2.0 - Advanced Grocery Price Comparison Platform

Welcome to SmartCart API v2.0! This is a comprehensive, production-ready backend for a grocery price comparison application with advanced features, enhanced security, and modern architecture.

## 🚀 What's New in v2.0

### ✨ Major Enhancements
- **🔐 Advanced Authentication & Security**: JWT tokens, role-based access control, rate limiting
- **🔍 Intelligent Search**: Full-text search, filters, autocomplete, location-based search
- **📊 Analytics & Insights**: Comprehensive analytics dashboard, user behavior tracking
- **🔔 Real-time Notifications**: Email notifications, price alerts, push notifications
- **⚡ Performance Optimization**: Redis caching, database indexing, connection pooling
- **📱 Modern API Design**: RESTful endpoints, comprehensive documentation, versioning
- **🛡️ Security Features**: Input sanitization, CORS protection, security headers
- **📈 Monitoring & Logging**: Structured logging, performance monitoring, error tracking

## 🎯 Core Features

### 🛒 Product Management
- **Advanced Product Search**: Full-text search with filters (category, price, dietary preferences)
- **Smart Filtering**: Filter by dietary restrictions, price range, store, location
- **Product Categories**: Organized product categorization with subcategories
- **Product Recommendations**: AI-powered product suggestions based on user behavior

### 🏪 Store Management
- **Store Locator**: Find stores by location with distance calculation
- **Store Hours**: Real-time store hours and availability
- **Store Reviews**: User-generated store reviews and ratings
- **EBT Support**: Filter stores that accept EBT payments

### 💰 Price Comparison
- **Real-time Price Tracking**: Live price updates across multiple stores
- **Price History**: Track price changes over time
- **Discount Alerts**: Get notified about sales and discounts
- **Savings Calculator**: Calculate potential savings per trip

### 👤 User Features
- **User Authentication**: Secure JWT-based authentication
- **Personalized Experience**: User preferences and dietary restrictions
- **Favorites**: Save favorite products and stores
- **Shopping Lists**: Create and manage shopping lists
- **Price Alerts**: Set price alerts for specific products

### 📊 Analytics & Insights
- **User Analytics**: Track user behavior and engagement
- **Product Analytics**: Popular products, trending items
- **Store Performance**: Store ratings, customer satisfaction
- **Price Analytics**: Price trends, market analysis
- **Export Capabilities**: Export data in JSON/CSV formats

### 🔔 Notifications
- **Email Notifications**: Configurable email alerts
- **Price Alerts**: Real-time price drop notifications
- **Discount Notifications**: Sale and promotion alerts
- **Review Reminders**: Gentle reminders to leave reviews

## 🛠️ Technology Stack

### Backend
- **Node.js** - Runtime environment
- **Express.js** - Web framework
- **PostgreSQL** - Primary database
- **Redis** - Caching and session storage
- **JWT** - Authentication tokens

### Security & Performance
- **Helmet** - Security headers
- **Rate Limiting** - API protection
- **Input Sanitization** - XSS protection
- **CORS** - Cross-origin resource sharing
- **Compression** - Response compression

### Monitoring & Logging
- **Winston** - Structured logging
- **Morgan** - HTTP request logging
- **Performance Monitoring** - Response time tracking

### Documentation
- **Swagger/OpenAPI** - API documentation
- **JSDoc** - Code documentation

## 📋 API Endpoints

### Authentication
```
POST   /auth/register          - Register new user
POST   /auth/login             - User login
POST   /auth/refresh           - Refresh access token
POST   /auth/logout            - User logout
GET    /auth/profile           - Get user profile
PUT    /auth/profile           - Update user profile
PUT    /auth/change-password   - Change password
```

### Products
```
GET    /api/products           - Get all products (with pagination)
GET    /api/products/:id       - Get product by ID
GET    /api/products/categories - Get product categories
GET    /api/products/categories/:category - Get products by category
GET    /api/products/search    - Search products with filters
```

### Stores
```
GET    /api/stores             - Get all stores
GET    /api/stores/:id         - Get store by ID
GET    /api/stores/nearby      - Find nearby stores
GET    /api/stores/search      - Search stores
```

### Search
```
GET    /api/search/products    - Advanced product search
GET    /api/search/stores      - Store search
GET    /api/search/suggestions - Autocomplete suggestions
GET    /api/search/popular     - Popular search terms
```

### Analytics (Admin Only)
```
GET    /api/analytics/overview - Platform overview
GET    /api/analytics/engagement - User engagement metrics
GET    /api/analytics/products/popular - Popular products
GET    /api/analytics/stores/performance - Store performance
GET    /api/analytics/pricing/analysis - Price analysis
GET    /api/analytics/users/behavior - User behavior
GET    /api/analytics/search/trends - Search trends
GET    /api/analytics/savings/insights - Savings insights
GET    /api/analytics/export/:type - Export analytics data
```

### Notifications
```
GET    /api/notifications      - Get user notifications
PUT    /api/notifications/:id/read - Mark notification as read
PUT    /api/notifications/read-all - Mark all as read
DELETE /api/notifications/:id  - Delete notification
GET    /api/notifications/preferences - Get notification preferences
PUT    /api/notifications/preferences - Update preferences
POST   /api/notifications/price-alerts - Create price alert
GET    /api/notifications/price-alerts - Get price alerts
DELETE /api/notifications/price-alerts/:id - Delete price alert
```

## 🚀 Quick Start

### Prerequisites
- Node.js (v16 or higher)
- PostgreSQL (v12 or higher)
- Redis (optional, for caching)
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/capstone-team-5/SmartCart-backend.git
   cd SmartCart-backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Setup**
   Create a `.env` file in the root directory:
   ```env
   # Server Configuration
   PORT=4444
   NODE_ENV=development
   
   # Database Configuration
   DATABASE_URL=postgresql://username:password@localhost:5432/cart_dev
   PG_HOST=localhost
   PG_PORT=5432
   PG_DATABASE=cart_dev
   PG_USER=postgres
   PG_PASSWORD=your_password
   
   # JWT Configuration
   JWT_SECRET=your_jwt_secret_key_here
   JWT_REFRESH_SECRET=your_jwt_refresh_secret_key_here
   
   # Redis Configuration (optional)
   REDIS_URL=redis://localhost:6379
   
   # Email Configuration (for notifications)
   EMAIL_USER=your_email@gmail.com
   EMAIL_PASS=your_email_password
   
   # Security
   CORS_ORIGIN=http://localhost:3000
   ```

4. **Database Setup**
   ```bash
   # Initialize database
   npm run db:init
   
   # Seed with sample data
   npm run db:seed
   ```

5. **Start the server**
   ```bash
   # Development mode
   npm run dev
   
   # Production mode
   npm start
   ```

### API Documentation
Once the server is running, visit:
- **API Documentation**: `http://localhost:4444/api-docs`
- **Health Check**: `http://localhost:4444/health`

## 🧪 Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate test coverage
npm run test:coverage
```

## 📊 Database Schema

The application uses PostgreSQL with the following key tables:

- **shopper** - User accounts and profiles
- **product** - Product catalog with dietary information
- **store** - Store locations and information
- **store_product** - Product availability and pricing
- **review** - User reviews and ratings
- **favorite** - User favorite products
- **saving** - Savings tracking
- **notifications** - User notifications
- **price_alerts** - Price alert subscriptions
- **search_logs** - Search analytics
- **analytics** - Various analytics tables

## 🔧 Configuration

### Environment Variables
- `PORT` - Server port (default: 4444)
- `NODE_ENV` - Environment (development/production)
- `DATABASE_URL` - PostgreSQL connection string
- `JWT_SECRET` - JWT signing secret
- `REDIS_URL` - Redis connection string
- `EMAIL_USER` - Email service username
- `EMAIL_PASS` - Email service password

### Rate Limiting
- **General API**: 100 requests per 15 minutes
- **Authentication**: 5 requests per 15 minutes
- **Search**: 30 requests per minute

## 🚀 Deployment

### Heroku
```bash
# Create Heroku app
heroku create your-app-name

# Add PostgreSQL addon
heroku addons:create heroku-postgresql:hobby-dev

# Add Redis addon (optional)
heroku addons:create heroku-redis:hobby-dev

# Set environment variables
heroku config:set NODE_ENV=production
heroku config:set JWT_SECRET=your_secret_key

# Deploy
git push heroku main
```

### Docker
```bash
# Build image
docker build -t smartcart-api .

# Run container
docker run -p 4444:4444 smartcart-api
```

## 📈 Performance Optimization

### Caching Strategy
- **Redis**: Session storage, API response caching
- **Database**: Query result caching
- **CDN**: Static asset caching

### Database Optimization
- **Indexes**: Strategic database indexing
- **Connection Pooling**: Efficient database connections
- **Query Optimization**: Optimized SQL queries

### API Optimization
- **Pagination**: Efficient data pagination
- **Compression**: Response compression
- **Rate Limiting**: API protection

## 🔒 Security Features

- **JWT Authentication**: Secure token-based authentication
- **Password Hashing**: bcrypt password encryption
- **Input Sanitization**: XSS protection
- **CORS Protection**: Cross-origin request security
- **Rate Limiting**: API abuse prevention
- **Security Headers**: Helmet.js security headers
- **SQL Injection Protection**: Parameterized queries

## 📝 API Documentation

The API is fully documented using Swagger/OpenAPI 3.0. Visit `/api-docs` when the server is running to see the interactive documentation.

### Authentication
Most endpoints require authentication. Include the JWT token in the Authorization header:
```
Authorization: Bearer <your_jwt_token>
```

### Response Format
All API responses follow a consistent format:
```json
{
  "data": {...},
  "message": "Success message",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the ISC License.

## 👥 Team Members

- **Diandre Miller** - Technical Lead
- **Ryan Fodera** - Backend Developer
- **Tafari Excell** - Full Stack Developer
- **Touhami Benmessaoud** - Backend Developer
- **Vandhana Mohan** - Design Lead

## 🆘 Support

For support and questions:
- **Email**: support@smartcart.com
- **Issues**: [GitHub Issues](https://github.com/capstone-team-5/SmartCart-backend/issues)
- **Documentation**: `/api-docs` endpoint

## 🔄 Version History

### v2.0.0 (Current)
- Complete API redesign
- Advanced authentication system
- Comprehensive analytics
- Real-time notifications
- Performance optimizations
- Enhanced security features

### v1.0.0 (Previous)
- Basic CRUD operations
- Simple product search
- Basic user management

---

**SmartCart API v2.0** - Making grocery shopping smarter, one price comparison at a time! 🛒✨
#   P e n n y W i z z  
 #   P e n n y W i z z  
 #   P e n n y W i z z  
 