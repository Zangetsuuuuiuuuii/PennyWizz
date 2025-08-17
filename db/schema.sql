DROP DATABASE IF EXISTS cart_dev;

CREATE DATABASE cart_dev;

\c cart_dev;

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE TABLE store (
    store_id SERIAL PRIMARY KEY,
    store_name TEXT NOT NULL,
    store_address TEXT NOT NULL,
    store_city TEXT NOT NULL,
    store_state TEXT NOT NULL,
    store_zipCode INTEGER NOT NULL,
    store_latitude DOUBLE PRECISION NOT NULL,
    store_longitude DOUBLE PRECISION NOT NULL,
    store_image TEXT,
    store_hours TEXT NOT NULL,
    store_accepts_EBT BOOLEAN DEFAULT true,
    store_phone_number TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE product ( 
    product_id SERIAL PRIMARY KEY,
    product_name TEXT NOT NULL,
    product_image TEXT NOT NULL,
    product_description TEXT,
    product_category TEXT NOT NULL,
    product_weight DECIMAL(6,2) DEFAULT 0 CHECK (product_weight >= 0),
    product_unit TEXT,
    product_brand TEXT,
    product_is_tree_nuts_free BOOLEAN DEFAULT false,
    product_is_egg_free BOOLEAN DEFAULT false,
    product_is_fresh BOOLEAN DEFAULT false,
    product_is_frozen BOOLEAN DEFAULT false,
    product_is_halal BOOLEAN DEFAULT false,
    product_is_kosher BOOLEAN DEFAULT false,
    product_is_non_processed BOOLEAN DEFAULT false,
    product_is_organic BOOLEAN DEFAULT false,
    product_is_vegetarian BOOLEAN DEFAULT false,
    product_is_stock BOOLEAN DEFAULT true,
    product_is_vegan_friendly BOOLEAN DEFAULT false,
    product_is_seafood BOOLEAN DEFAULT false,
    product_is_peanut_free BOOLEAN DEFAULT false,
    product_is_caffeine BOOLEAN DEFAULT false,
    product_is_dairy_free BOOLEAN DEFAULT false ,
    product_is_no_preservatives BOOLEAN DEFAULT false,
    product_is_no_added_sugar BOOLEAN DEFAULT false,
    product_is_nuts_free BOOLEAN DEFAULT false,
    product_is_keto_friendly BOOLEAN DEFAULT false,
    product_is_low_carb_diet BOOLEAN DEFAULT false,
    product_is_gluten_free BOOLEAN DEFAULT false,
    product_is_international BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE store_product (
    store_product_id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES product ON DELETE CASCADE,
    store_id INTEGER NOT NULL REFERENCES store ON DELETE CASCADE,
    product_price DECIMAL(6,2) NOT NULL DEFAULT 0 CHECK (product_price >= 0),
    product_discount DECIMAL(4,2) DEFAULT 0 CHECK (product_discount >= 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE shopper(
  shopper_firebase_uid TEXT PRIMARY KEY UNIQUE NOT NULL,
  shopper_email VARCHAR(255) UNIQUE NOT NULL,
  shopper_first_name VARCHAR(255) NOT NULL,
  shopper_last_name VARCHAR(255) NOT NULL,
  password_hash TEXT,
  phone TEXT,
  dietary_preferences TEXT[],
  location_latitude DOUBLE PRECISION,
  location_longitude DOUBLE PRECISION,
  location_zipcode TEXT,
  profile_image TEXT,
  is_active BOOLEAN DEFAULT true,
  role TEXT DEFAULT 'user' CHECK (role IN ('user', 'admin', 'analyst')),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login TIMESTAMP
);

CREATE TABLE refresh_tokens (
    token_id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES shopper(shopper_firebase_uid) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE review (
    review_id SERIAL PRIMARY KEY,
    shopper_firebase_uid TEXT NOT NULL REFERENCES shopper ON DELETE CASCADE,
    store_id INTEGER NOT NULL REFERENCES store ON DELETE CASCADE, 
    review_rating NUMERIC NOT NULL CHECK (review_rating >= 1 AND review_rating <= 5),
    review_comment TEXT,
    review_timestamp TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_verified BOOLEAN DEFAULT false,
    helpful_count INTEGER DEFAULT 0
);

CREATE TABLE favorite (
    favorite_id SERIAL PRIMARY KEY,
    shopper_firebase_uid TEXT NOT NULL REFERENCES shopper,
    product_id INTEGER NOT NULL REFERENCES product,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(shopper_firebase_uid, product_id)
); 

CREATE TABLE saving (
    saving_id SERIAL PRIMARY KEY,
    shopper_firebase_uid TEXT NOT NULL REFERENCES shopper ON DELETE CASCADE,
    saving_timestamp TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    store_name TEXT NOT NULL, 
    saving_per_trip DECIMAL(6,2) NOT NULL DEFAULT 0 CHECK (saving_per_trip >= 0),
    saving_total DECIMAL(10,2) DEFAULT 0 CHECK (saving_total >= 0),
    items_count INTEGER DEFAULT 0
); 

CREATE TABLE location (
    location_id SERIAL PRIMARY KEY,
    location_zipCode INTEGER NOT NULL,
    location_latitude DOUBLE PRECISION NOT NULL,
    location_longitude DOUBLE PRECISION NOT NULL,
    location_name TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- New tables for enhanced features

CREATE TABLE notifications (
    notification_id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES shopper(shopper_firebase_uid) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'error', 'price_alert', 'discount_alert')),
    is_read BOOLEAN DEFAULT false,
    read_at TIMESTAMP,
    action_url TEXT,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE notification_preferences (
    preference_id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES shopper(shopper_firebase_uid) ON DELETE CASCADE UNIQUE,
    email_notifications BOOLEAN DEFAULT true,
    push_notifications BOOLEAN DEFAULT true,
    price_alerts BOOLEAN DEFAULT true,
    new_product_alerts BOOLEAN DEFAULT false,
    discount_alerts BOOLEAN DEFAULT true,
    review_reminders BOOLEAN DEFAULT false,
    weekly_summary BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE price_alerts (
    alert_id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES shopper(shopper_firebase_uid) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES product ON DELETE CASCADE,
    target_price DECIMAL(6,2) NOT NULL,
    alert_type TEXT DEFAULT 'below' CHECK (alert_type IN ('below', 'above')),
    is_active BOOLEAN DEFAULT true,
    triggered_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE search_logs (
    search_id SERIAL PRIMARY KEY,
    user_id TEXT REFERENCES shopper(shopper_firebase_uid) ON DELETE SET NULL,
    search_term TEXT NOT NULL,
    filters JSONB,
    results_count INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE user_sessions (
    session_id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES shopper(shopper_firebase_uid) ON DELETE CASCADE,
    session_token TEXT NOT NULL UNIQUE,
    ip_address INET,
    user_agent TEXT,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE product_views (
    view_id SERIAL PRIMARY KEY,
    user_id TEXT REFERENCES shopper(shopper_firebase_uid) ON DELETE SET NULL,
    product_id INTEGER NOT NULL REFERENCES product ON DELETE CASCADE,
    store_id INTEGER REFERENCES store ON DELETE SET NULL,
    view_duration INTEGER, -- in seconds
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE shopping_lists (
    list_id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES shopper(shopper_firebase_uid) ON DELETE CASCADE,
    list_name TEXT NOT NULL,
    is_public BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE shopping_list_items (
    item_id SERIAL PRIMARY KEY,
    list_id INTEGER NOT NULL REFERENCES shopping_lists ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES product ON DELETE CASCADE,
    quantity INTEGER DEFAULT 1,
    notes TEXT,
    is_purchased BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE store_hours (
    hours_id SERIAL PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES store ON DELETE CASCADE,
    day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
    open_time TIME,
    close_time TIME,
    is_closed BOOLEAN DEFAULT false,
    UNIQUE(store_id, day_of_week)
);

-- Indexes for better performance
CREATE INDEX idx_product_category ON product(product_category);
CREATE INDEX idx_product_brand ON product(product_brand);
CREATE INDEX idx_store_city ON store(store_city);
CREATE INDEX idx_store_state ON store(store_state);
CREATE INDEX idx_store_location ON store(store_latitude, store_longitude);
CREATE INDEX idx_store_product_price ON store_product(product_price);
CREATE INDEX idx_store_product_discount ON store_product(product_discount);
CREATE INDEX idx_review_rating ON review(review_rating);
CREATE INDEX idx_review_timestamp ON review(review_timestamp);
CREATE INDEX idx_favorite_user ON favorite(shopper_firebase_uid);
CREATE INDEX idx_favorite_product ON favorite(product_id);
CREATE INDEX idx_saving_user ON saving(shopper_firebase_uid);
CREATE INDEX idx_saving_timestamp ON saving(saving_timestamp);
CREATE INDEX idx_notification_user ON notifications(user_id);
CREATE INDEX idx_notification_read ON notifications(is_read);
CREATE INDEX idx_price_alert_user ON price_alerts(user_id);
CREATE INDEX idx_price_alert_active ON price_alerts(is_active);
CREATE INDEX idx_search_logs_term ON search_logs(search_term);
CREATE INDEX idx_search_logs_timestamp ON search_logs(created_at);
CREATE INDEX idx_product_views_user ON product_views(user_id);
CREATE INDEX idx_product_views_product ON product_views(product_id);

-- Full-text search indexes
CREATE INDEX idx_product_name_fts ON product USING gin(to_tsvector('english', product_name));
CREATE INDEX idx_product_description_fts ON product USING gin(to_tsvector('english', COALESCE(product_description, '')));
CREATE INDEX idx_store_name_fts ON store USING gin(to_tsvector('english', store_name));

-- Triggers for updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_store_updated_at BEFORE UPDATE ON store
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_product_updated_at BEFORE UPDATE ON product
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_store_product_updated_at BEFORE UPDATE ON store_product
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_shopper_updated_at BEFORE UPDATE ON shopper
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_notification_preferences_updated_at BEFORE UPDATE ON notification_preferences
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_shopping_lists_updated_at BEFORE UPDATE ON shopping_lists
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to calculate distance between two points
CREATE OR REPLACE FUNCTION calculate_distance(lat1 DOUBLE PRECISION, lon1 DOUBLE PRECISION, lat2 DOUBLE PRECISION, lon2 DOUBLE PRECISION)
RETURNS DOUBLE PRECISION AS $$
BEGIN
    RETURN 3959 * acos(
        cos(radians(lat1)) * 
        cos(radians(lat2)) * 
        cos(radians(lon2) - radians(lon1)) + 
        sin(radians(lat1)) * 
        sin(radians(lat2))
    );
END;
$$ LANGUAGE plpgsql;

-- Function to get nearby stores
CREATE OR REPLACE FUNCTION get_nearby_stores(user_lat DOUBLE PRECISION, user_lon DOUBLE PRECISION, radius_miles DOUBLE PRECISION DEFAULT 10)
RETURNS TABLE (
    store_id INTEGER,
    store_name TEXT,
    distance DOUBLE PRECISION
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        s.store_id,
        s.store_name,
        calculate_distance(user_lat, user_lon, s.store_latitude, s.store_longitude) as distance
    FROM store s
    WHERE calculate_distance(user_lat, user_lon, s.store_latitude, s.store_longitude) <= radius_miles
    ORDER BY distance;
END;
$$ LANGUAGE plpgsql;

-- Function to get product recommendations
CREATE OR REPLACE FUNCTION get_product_recommendations(user_id TEXT, limit_count INTEGER DEFAULT 10)
RETURNS TABLE (
    product_id INTEGER,
    product_name TEXT,
    product_category TEXT,
    recommendation_score DOUBLE PRECISION
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        p.product_id,
        p.product_name,
        p.product_category,
        (COUNT(f.shopper_firebase_uid) * 0.3 + COUNT(r.review_id) * 0.2 + AVG(r.review_rating) * 0.5) as recommendation_score
    FROM product p
    LEFT JOIN favorite f ON p.product_id = f.product_id
    LEFT JOIN review r ON p.product_id = r.product_id
    WHERE p.product_id NOT IN (
        SELECT product_id FROM favorite WHERE shopper_firebase_uid = user_id
    )
    GROUP BY p.product_id, p.product_name, p.product_category
    ORDER BY recommendation_score DESC
    LIMIT limit_count;
END;
$$ LANGUAGE plpgsql;

-- Insert default notification preferences for existing users
INSERT INTO notification_preferences (user_id, email_notifications, push_notifications, price_alerts, new_product_alerts, discount_alerts, review_reminders, weekly_summary)
SELECT 
    shopper_firebase_uid,
    true, true, true, false, true, false, true
FROM shopper
ON CONFLICT (user_id) DO NOTHING;
