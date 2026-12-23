require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const { AP_DISTRICTS, detectDistrict } = require('./apDistricts');

const isRemoteDb =
  process.env.DATABASE_URL &&
  !/localhost|127\.0\.0\.1/i.test(process.env.DATABASE_URL);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ...(isRemoteDb ? { ssl: { rejectUnauthorized: false } } : {}),
  ...(process.env.VERCEL ? { max: 5 } : {}),
});

pool.on('error', (err, client) => {
  console.error('Unexpected error on idle client', err);
  process.exit(-1);
});

async function initDB() {
  try {
    const client = await pool.connect();
    console.log('Connected to the PostgreSQL database on Supabase.');

    // Create Users Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        identifier TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        name TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Add new columns if they don't exist
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS push_token TEXT;`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS points INTEGER DEFAULT 0;`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS security_question TEXT;`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS security_answer TEXT;`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT;`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE;`);

    // Create Email OTP Verification Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS email_otps (
        email TEXT PRIMARY KEY,
        otp_hash TEXT NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        attempts INTEGER DEFAULT 0,
        verified BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create Staff Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS staff (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        department TEXT NOT NULL,
        phone TEXT
      )
    `);
    
    // Add columns to staff if not exists
    await client.query(`ALTER TABLE staff ADD COLUMN IF NOT EXISTS push_token TEXT;`);
    await client.query(`ALTER TABLE staff ADD COLUMN IF NOT EXISTS district TEXT;`);

    // Create Reports Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS reports (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        category TEXT,
        description TEXT,
        department TEXT,
        lat DOUBLE PRECISION,
        lng DOUBLE PRECISION,
        address TEXT,
        status TEXT DEFAULT 'Pending',
        image_url TEXT,
        resolution_image_url TEXT,
        assigned_staff_id INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        reviewed_at TIMESTAMP,
        progress_at TIMESTAMP,
        completed_at TIMESTAMP,
        solved_at TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (assigned_staff_id) REFERENCES staff (id)
      )
    `);

    await client.query(`ALTER TABLE reports ADD COLUMN IF NOT EXISTS district TEXT;`);
    await client.query(`ALTER TABLE reports ALTER COLUMN lat TYPE DOUBLE PRECISION;`);
    await client.query(`ALTER TABLE reports ALTER COLUMN lng TYPE DOUBLE PRECISION;`);

    // Create Notifications Table (supports both Citizens and Field Agents)
    await client.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        user_id INTEGER,
        staff_id INTEGER,
        report_id INTEGER,
        type TEXT DEFAULT 'general',
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (staff_id) REFERENCES staff (id)
      )
    `);

    await client.query(`ALTER TABLE notifications ALTER COLUMN user_id DROP NOT NULL;`);
    await client.query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS staff_id INTEGER;`);
    await client.query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS report_id INTEGER;`);
    await client.query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'general';`);

    // Create District Admins Table for Authentication
    await client.query(`
      CREATE TABLE IF NOT EXISTS district_admins (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        district TEXT,
        role TEXT DEFAULT 'district_admin',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Enable Row Level Security
    await client.query(`ALTER TABLE users ENABLE ROW LEVEL SECURITY;`);
    await client.query(`ALTER TABLE staff ENABLE ROW LEVEL SECURITY;`);
    await client.query(`ALTER TABLE reports ENABLE ROW LEVEL SECURITY;`);
    await client.query(`ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;`);
    await client.query(`ALTER TABLE district_admins ENABLE ROW LEVEL SECURITY;`);
    await client.query(`ALTER TABLE email_otps ENABLE ROW LEVEL SECURITY;`);

    // Performance Optimization: Add Indexes
    await client.query(`CREATE INDEX IF NOT EXISTS idx_users_identifier ON users(identifier);`);
    await client.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique ON users (TRIM(identifier));`);
    await client.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique ON users (LOWER(email)) WHERE email IS NOT NULL AND email != '';`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_reports_user_id ON reports(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_reports_district ON reports(district);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_staff_district ON staff(district);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_reports_assigned_staff_id ON reports(assigned_staff_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports(created_at);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_notifications_staff_id ON notifications(staff_id);`);

    // Seed District Admins Table
    const adminCheck = await client.query("SELECT COUNT(*) FROM district_admins");
    if (parseInt(adminCheck.rows[0].count) === 0) {
      console.log('Seeding District Admins for all 26 AP Districts and Super Admin...');
      const defaultPasswordHash = await bcrypt.hash('admin123', 10);
      
      // 1. Super Admin
      await client.query(
        "INSERT INTO district_admins (username, password, district, role) VALUES ($1, $2, $3, $4)",
        ['admin', defaultPasswordHash, null, 'super_admin']
      );

      // 2. 26 District Admins
      for (const d of AP_DISTRICTS) {
        const username = `admin_${d.code}`;
        const pwd = `${d.code}@123`;
        const pwdHash = await bcrypt.hash(pwd, 10);
        await client.query(
          "INSERT INTO district_admins (username, password, district, role) VALUES ($1, $2, $3, $4)",
          [username, pwdHash, d.name, 'district_admin']
        );
      }
      console.log('Successfully seeded 26 AP District Admins + Super Admin.');
    }

    // Distribute/Seed Staff across the 26 Districts
    const staffCheck = await client.query("SELECT COUNT(*) FROM staff WHERE district IS NULL OR district = ''");
    if (parseInt(staffCheck.rows[0].count) > 0) {
      console.log('Assigning existing unassigned staff across the 26 AP districts...');
      const allStaff = await client.query("SELECT id FROM staff WHERE district IS NULL OR district = ''");
      for (let i = 0; i < allStaff.rows.length; i++) {
        const assignedDistrict = AP_DISTRICTS[i % AP_DISTRICTS.length].name;
        await client.query("UPDATE staff SET district = $1 WHERE id = $2", [assignedDistrict, allStaff.rows[i].id]);
      }
    }

    // Ensure all 26 districts have at least a few staff members
    for (const d of AP_DISTRICTS) {
      const dStaffCount = await client.query("SELECT COUNT(*) FROM staff WHERE district = $1", [d.name]);
      if (parseInt(dStaffCount.rows[0].count) === 0) {
        const sampleDepts = [
          'Municipal Corporation (Road Maintenance)',
          'Municipal Corporation (Solid Waste Management)',
          'Electricity Board / Power Distribution Department',
          'Municipal Corporation (Sanitation Department)',
          'Municipal Corporation (Water Supply Department)'
        ];
        const sampleNames = ['Suresh Babu', 'Venkat Rao', 'Kishore Kumar', 'Lakshmi Narayana', 'Praveen Reddy'];
        for (let j = 0; j < sampleDepts.length; j++) {
          const phone = '9' + Math.floor(Math.random() * 900000000 + 100000000).toString();
          await client.query(
            "INSERT INTO staff (name, department, phone, district) VALUES ($1, $2, $3, $4)",
            [`${sampleNames[j]} (${d.code.toUpperCase()})`, sampleDepts[j], phone, d.name]
          );
        }
      }
    }

    // 1. Remove all dummy / synthetic complaints (e.g. Unsplash placeholders)
    await client.query("DELETE FROM reports WHERE image_url LIKE '%unsplash.com%'");

    // 2. Preserve and align ALL real user-submitted complaints based strictly on the user's actual GPS location and address
    console.log('Mapping real user complaints to their true districts based on their exact GPS coordinates and addresses...');
    const allUserReports = await client.query("SELECT id, address, lat, lng, district FROM reports WHERE lat IS NOT NULL AND lng IS NOT NULL");
    for (const r of allUserReports.rows) {
      const realDistrict = detectDistrict(r.address || '', parseFloat(r.lat), parseFloat(r.lng));
      if (realDistrict && realDistrict !== r.district) {
        console.log(`Setting Report #${r.id} (${r.address || `${r.lat}, ${r.lng}`}) to true district: ${realDistrict}`);
        await client.query("UPDATE reports SET district = $1 WHERE id = $2", [realDistrict, r.id]);
      }
    }

    // 3. For any reports with missing district, compute from address or coordinates
    const remainingNulls = await client.query("SELECT id, address, lat, lng FROM reports WHERE district IS NULL OR district = ''");
    for (const r of remainingNulls.rows) {
      const d = detectDistrict(r.address || '', r.lat ? parseFloat(r.lat) : null, r.lng ? parseFloat(r.lng) : null);
      await client.query("UPDATE reports SET district = $1 WHERE id = $2", [d, r.id]);
    }

    // 4. Enable Supabase Realtime Broadcast Triggers on core tables (zero PII payload)
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = 'realtime' AND p.proname = 'send'
        ) THEN
          CREATE OR REPLACE FUNCTION public.notify_civic_realtime()
          RETURNS trigger
          LANGUAGE plpgsql
          SECURITY DEFINER
          SET search_path = public, realtime
          AS $fn$
          DECLARE
            payload jsonb;
          BEGIN
            IF TG_TABLE_NAME = 'reports' THEN
              payload := jsonb_build_object(
                'table', TG_TABLE_NAME,
                'op', TG_OP,
                'record_id', COALESCE(NEW.id, OLD.id),
                'user_id', COALESCE(NEW.user_id, OLD.user_id),
                'assigned_staff_id', COALESCE(NEW.assigned_staff_id, OLD.assigned_staff_id),
                'district', COALESCE(NEW.district, OLD.district),
                'status', COALESCE(NEW.status, OLD.status),
                'ts', extract(epoch from clock_timestamp())::bigint
              );
            ELSIF TG_TABLE_NAME = 'notifications' THEN
              payload := jsonb_build_object(
                'table', TG_TABLE_NAME,
                'op', TG_OP,
                'record_id', COALESCE(NEW.id, OLD.id),
                'user_id', COALESCE(NEW.user_id, OLD.user_id),
                'staff_id', COALESCE(NEW.staff_id, OLD.staff_id),
                'ts', extract(epoch from clock_timestamp())::bigint
              );
            ELSE
              payload := jsonb_build_object(
                'table', TG_TABLE_NAME,
                'op', TG_OP,
                'record_id', COALESCE(NEW.id, OLD.id),
                'ts', extract(epoch from clock_timestamp())::bigint
              );
            END IF;

            PERFORM realtime.send(payload, 'db_change', 'civic-db-sync', false);
            RETURN COALESCE(NEW, OLD);
          END;
          $fn$;

          DROP TRIGGER IF EXISTS trg_reports_realtime ON public.reports;
          CREATE TRIGGER trg_reports_realtime
          AFTER INSERT OR UPDATE OR DELETE ON public.reports
          FOR EACH ROW EXECUTE FUNCTION public.notify_civic_realtime();

          DROP TRIGGER IF EXISTS trg_notifications_realtime ON public.notifications;
          CREATE TRIGGER trg_notifications_realtime
          AFTER INSERT OR UPDATE OR DELETE ON public.notifications
          FOR EACH ROW EXECUTE FUNCTION public.notify_civic_realtime();

          DROP TRIGGER IF EXISTS trg_users_realtime ON public.users;
          CREATE TRIGGER trg_users_realtime
          AFTER INSERT OR UPDATE OR DELETE ON public.users
          FOR EACH ROW EXECUTE FUNCTION public.notify_civic_realtime();

          DROP TRIGGER IF EXISTS trg_staff_realtime ON public.staff;
          CREATE TRIGGER trg_staff_realtime
          AFTER INSERT OR UPDATE OR DELETE ON public.staff
          FOR EACH ROW EXECUTE FUNCTION public.notify_civic_realtime();
        END IF;
      END
      $$;
    `);

    client.release();
  } catch (err) {
    console.error('Error initializing database:', err);
  }
}

const initPromise = initDB();

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
  ready: initPromise
};
