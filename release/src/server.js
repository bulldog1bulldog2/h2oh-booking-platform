import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { calculateBookingPrice } from './lib/booking.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 8787);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});
const PostgresSessionStore = connectPgSimple(session);
const adminEmail = String(process.env.ADMIN_EMAIL || 'mack@h2ohcruises.com').toLowerCase();
const adminHash = bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'change-me-now', 12);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '1mb' }));
app.set('trust proxy', 1);

app.use(
  session({
    store: new PostgresSessionStore({
      pool,
      tableName: 'user_sessions',
      createTableIfMissing: true
    }),
    secret: process.env.SESSION_SECRET || 'development-only-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 8 * 60 * 60 * 1000
    }
  })
);
app.use(express.static(path.join(__dirname, '..', 'public')));

const auth = (req, res, next) => req.session.user ? next() : res.status(401).json({ error: 'Please sign in.' });
const text = value => String(value ?? '').trim();
const bool = value => value !== false && value !== 'false';
const jsonArray = value => Array.isArray(value) ? value.map(String) : [];
const numberOrNull = value => value === '' || value == null ? null : Number(value);
const positiveInt = value => Number.isInteger(Number(value)) && Number(value) > 0;
const bookingCode = () => `H2OH-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
const numeric = value => Number(value || 0);

app.get('/api/health', async (_req, res, next) => {
  try { const result = await pool.query('SELECT NOW() time'); res.json({ ok: true, databaseTime: result.rows[0].time }); }
  catch (error) { next(error); }
});
app.get('/api/session', (req, res) => res.json({ loggedIn: Boolean(req.session.user), user: req.session.user || null }));
app.post('/api/login', async (req, res) => {
  const valid = text(req.body.email).toLowerCase() === adminEmail && await bcrypt.compare(text(req.body.password), adminHash);
  if (!valid) return res.status(401).json({ error: 'Email or password is incorrect.' });
  req.session.user = { email: adminEmail, role: 'Administrator' };
  res.json({ ok: true, user: req.session.user });
});
app.post('/api/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.post('/api/discount-codes/validate', auth, async (req, res, next) => {
  try {
    const code = text(req.body.code).toUpperCase();

    if (!code) {
      return res.status(400).json({
        error: 'Enter a discount code.',
      });
    }

    const result = await pool.query(
      `SELECT
         dc.*,
         COUNT(dcr.id)::int AS uses_count
       FROM discount_codes dc
       LEFT JOIN discount_code_redemptions dcr
         ON dcr.discount_code_id = dc.id
       WHERE UPPER(dc.code) = $1
       GROUP BY dc.id`,
      [code],
    );

    const discount = result.rows[0];

    if (!discount) {
      return res.status(404).json({
        error: 'Discount code not found.',
      });
    }

    if (!discount.active) {
      return res.status(400).json({
        error: 'This discount code is inactive.',
      });
    }

    const now = new Date();

    if (
      discount.valid_from &&
      new Date(discount.valid_from) > now
    ) {
      return res.status(400).json({
        error: 'This discount code is not active yet.',
      });
    }

    if (
      discount.valid_until &&
      new Date(discount.valid_until) < now
    ) {
      return res.status(400).json({
        error: 'This discount code has expired.',
      });
    }

    if (
      discount.max_uses !== null &&
      Number(discount.uses_count) >= Number(discount.max_uses)
    ) {
      return res.status(400).json({
        error: 'This discount code has reached its usage limit.',
      });
    }

    res.json({
      ok: true,
      discountCode: {
        id: discount.id,
        code: discount.code,
        discountPercent: Number(discount.discount_percent),
        discountTargets: Array.isArray(discount.discount_targets)
          ? discount.discount_targets
          : [],
        maxUses:
          discount.max_uses === null
            ? null
            : Number(discount.max_uses),
        usesCount: Number(discount.uses_count || 0),
        remainingUses:
          discount.max_uses === null
            ? null
            : Math.max(
                0,
                Number(discount.max_uses) -
                  Number(discount.uses_count || 0),
              ),
        validFrom: discount.valid_from,
        validUntil: discount.valid_until,
        description: discount.description,
      },
    });
  } catch (error) {
    next(error);
  }
});
app.get("/v/:guestToken", (req, res) => {
    res.sendFile(path.join(__dirname, "../public/portal.html"));
});
app.get('/api/portal/quotes/:guestToken', async (req, res, next) => {
  try {
    const guestToken = text(req.params.guestToken);

    const quoteResult = await pool.query(
      `SELECT
         q.id,
         q.quote_code,
         q.customer_name,
         q.experience_id,
         q.package_id,
         q.yacht_id,
         q.guest_count,
         q.adults,
         q.children_5_plus,
         q.children_under_5,
         q.charter_at,
         q.valid_until,
         q.status,
         q.subtotal,
         q.deposit_due,
         q.balance_due,
         q.pricing_snapshot,
         q.guest_editing_enabled,
         q.approval_status,
         q.current_version,
         q.accepted_at,
         y.name AS yacht_name,
         y.capacity AS yacht_capacity,
         y.amenities AS yacht_amenities,
         e.name AS experience_name,
         e.description AS experience_description,
         p.name AS package_name,
         p.description AS package_description
       FROM quotes q
       JOIN yachts y ON y.id = q.yacht_id
       JOIN experiences e ON e.id = q.experience_id
       LEFT JOIN packages p ON p.id = q.package_id
       WHERE q.guest_token::text = $1
         AND q.guest_access_enabled = TRUE`,
      [guestToken],
    );

    const quote = quoteResult.rows[0];

    if (!quote) {
      return res.status(404).json({ error: 'Quote portal not found.' });
    }

    const addOnsResult = await pool.query(
      `SELECT
         qa.add_on_id,
         a.name,
         a.category,
         qa.quantity,
         qa.unit_price,
         qa.line_total
       FROM quote_add_ons qa
       JOIN add_ons a ON a.id = qa.add_on_id
       WHERE qa.quote_id = $1
       ORDER BY a.category, a.name`,
      [quote.id],
    );

    await pool.query(
      `UPDATE quotes
       SET guest_last_viewed_at = NOW()
       WHERE id = $1`,
      [quote.id],
    );

    await pool.query(
      `INSERT INTO quote_portal_events (
         quote_id,
         event_type,
         actor_type,
         event_data
       )
       VALUES ($1, 'portal_viewed', 'guest', $2::jsonb)`,
      [
        quote.id,
        JSON.stringify({
          userAgent: req.get('user-agent') || '',
          ip: req.ip || '',
        }),
      ],
    );

    res.json({
      quote: {
        quote_code: quote.quote_code,
        customer_name: quote.customer_name,
        charter_at: quote.charter_at,
        valid_until: quote.valid_until,
        status: quote.status,
        guest_count: quote.guest_count,
        adults: quote.adults,
        children_5_plus: quote.children_5_plus,
        children_under_5: quote.children_under_5,
        yacht: {
          id: quote.yacht_id,
          name: quote.yacht_name,
          capacity: quote.yacht_capacity,
          amenities: quote.yacht_amenities || [],
        },
        experience: {
          id: quote.experience_id,
          name: quote.experience_name,
          description: quote.experience_description || '',
        },
        package: quote.package_id
          ? {
              id: quote.package_id,
              name: quote.package_name,
              description: quote.package_description || '',
            }
          : null,
        add_ons: addOnsResult.rows,
        pricing: {
          subtotal: quote.subtotal,
          deposit_due: quote.deposit_due,
          balance_due: quote.balance_due,
          snapshot: quote.pricing_snapshot || {},
        },
        portal: {
          editing_enabled: quote.guest_editing_enabled,
          approval_status: quote.approval_status,
          current_version: quote.current_version,
          accepted_at: quote.accepted_at,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});
app.patch('/api/portal/quotes/:guestToken', async (req, res, next) => {
  const client = await pool.connect();

  try {
    const guestToken = text(req.params.guestToken);

    const quoteResult = await client.query(
      `SELECT
         q.*,
         y.capacity AS yacht_capacity
       FROM quotes q
       JOIN yachts y ON y.id = q.yacht_id
       WHERE q.guest_token::text = $1
         AND q.guest_access_enabled = TRUE
       FOR UPDATE`,
      [guestToken],
    );

    const quote = quoteResult.rows[0];

    if (!quote) {
      return res.status(404).json({
        error: 'Quote portal not found.',
      });
    }

    if (!quote.guest_editing_enabled) {
      return res.status(403).json({
        error: 'Guest editing is not currently enabled for this quote.',
      });
    }

    const allowedFields = [
      'adults',
      'children_5_plus',
      'children_under_5',
    ];

    const suppliedFields = Object.keys(req.body);

    if (!suppliedFields.length) {
      return res.status(400).json({
        error: 'No changes were supplied.',
      });
    }

    const unsupportedFields = suppliedFields.filter(
      field => !allowedFields.includes(field),
    );

    if (unsupportedFields.length) {
      return res.status(400).json({
        error: `These fields cannot be edited here: ${unsupportedFields.join(', ')}`,
      });
    }

    const adults =
      req.body.adults === undefined
        ? Number(quote.adults)
        : Number(req.body.adults);

    const children5Plus =
      req.body.children_5_plus === undefined
        ? Number(quote.children_5_plus)
        : Number(req.body.children_5_plus);

    const childrenUnder5 =
      req.body.children_under_5 === undefined
        ? Number(quote.children_under_5)
        : Number(req.body.children_under_5);

    const guestValues = [
      adults,
      children5Plus,
      childrenUnder5,
    ];

    if (
      guestValues.some(
        value => !Number.isInteger(value) || value < 0,
      )
    ) {
      return res.status(400).json({
        error: 'Guest counts must be whole numbers of zero or greater.',
      });
    }

    const guestCount =
      adults +
      children5Plus +
      childrenUnder5;

    if (guestCount < 1) {
      return res.status(400).json({
        error: 'A charter must have at least one guest.',
      });
    }

    if (guestCount > Number(quote.yacht_capacity)) {
      return res.status(400).json({
        error: `This yacht can accommodate no more than ${quote.yacht_capacity} guests.`,
      });
    }

    const oldValues = {
      adults: Number(quote.adults),
      children_5_plus: Number(quote.children_5_plus),
      children_under_5: Number(quote.children_under_5),
      guest_count: Number(quote.guest_count),
    };

    const newValues = {
      adults,
      children_5_plus: children5Plus,
      children_under_5: childrenUnder5,
      guest_count: guestCount,
    };

    const changed =
      oldValues.adults !== newValues.adults ||
      oldValues.children_5_plus !== newValues.children_5_plus ||
      oldValues.children_under_5 !== newValues.children_under_5 ||
      oldValues.guest_count !== newValues.guest_count;

    if (!changed) {
      return res.json({
        ok: true,
        message: 'No guest-count changes were needed.',
        guests: newValues,
      });
    }

    await client.query('BEGIN');

    const nextVersion = Number(quote.current_version) + 1;

    const updatedResult = await client.query(
      `UPDATE quotes
       SET adults = $1,
           children_5_plus = $2,
           children_under_5 = $3,
           guest_count = $4,
           approval_status = 'pending',
           current_version = $5,
           guest_last_edited_at = NOW(),
           customer_replied_at = NOW(),
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        adults,
        children5Plus,
        childrenUnder5,
        guestCount,
        nextVersion,
        quote.id,
      ],
    );

    const updatedQuote = updatedResult.rows[0];

    await client.query(
      `INSERT INTO quote_versions (
         quote_id,
         version_number,
         source,
         created_by,
         change_summary,
         quote_snapshot
       )
       VALUES ($1, $2, 'guest', $3, $4, $5::jsonb)`,
      [
        quote.id,
        nextVersion,
        quote.customer_email || quote.customer_name,
        'Guest updated party size',
        JSON.stringify(updatedQuote),
      ],
    );

    await client.query(
      `INSERT INTO quote_portal_events (
         quote_id,
         event_type,
         actor_type,
         event_data
       )
       VALUES ($1, 'guest_count_updated', 'guest', $2::jsonb)`,
      [
        quote.id,
        JSON.stringify({
          old: oldValues,
          new: newValues,
          version: nextVersion,
          submittedAt: new Date().toISOString(),
        }),
      ],
    );

    await client.query('COMMIT');

    res.json({
      ok: true,
      message:
        'Your guest count was updated and sent to H2OH for pricing review.',
      guests: newValues,
      approval_status: 'pending',
      current_version: nextVersion,
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});
app.post('/api/portal/quotes/:guestToken/change-requests', async (req, res, next) => {
  try {
    const guestToken = text(req.params.guestToken);
    const message = text(req.body.message);

    if (!message) {
      return res.status(400).json({
        error: 'Please describe the change you would like to request.',
      });
    }

    if (message.length > 2000) {
      return res.status(400).json({
        error: 'Your request must be 2,000 characters or fewer.',
      });
    }

    const quoteResult = await pool.query(
      `SELECT id, quote_code, customer_name
       FROM quotes
       WHERE guest_token::text = $1
         AND guest_access_enabled = TRUE`,
      [guestToken],
    );

    const quote = quoteResult.rows[0];

    if (!quote) {
      return res.status(404).json({
        error: 'Quote portal not found.',
      });
    }

    await pool.query(
      `INSERT INTO quote_portal_events (
         quote_id,
         event_type,
         actor_type,
         event_data
       )
       VALUES ($1, 'change_requested', 'guest', $2::jsonb)`,
      [
        quote.id,
        JSON.stringify({
          message,
          quoteCode: quote.quote_code,
          customerName: quote.customer_name,
          submittedAt: new Date().toISOString(),
        }),
      ],
    );

    await pool.query(
      `UPDATE quotes
       SET customer_replied_at = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [quote.id],
    );

    res.status(201).json({
      ok: true,
      message: 'Your request has been sent to the H2OH team.',
    });
  } catch (error) {
    next(error);
  }
});
app.get('/api/quotes/pending-review', auth, async (_req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT DISTINCT ON (q.id)
        q.id AS quote_id,
        q.quote_code,
        q.customer_name,
        q.customer_email,
        q.status,
        q.approval_status,
        q.current_version,
        q.guest_count,
        q.adults,
        q.children_5_plus,
        q.children_under_5,
        q.updated_at,
        e.id AS event_id,
        e.event_type,
        e.actor_type,
        e.event_data,
        e.created_at AS event_created_at
      FROM quotes q
      JOIN quote_portal_events e
        ON e.quote_id = q.id
      WHERE q.approval_status = 'pending'
        AND e.actor_type = 'guest'
        AND e.event_type IN (
          'guest_count_updated',
          'change_requested'
        )
      ORDER BY q.id, e.created_at DESC
    `);

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});
app.post('/api/quotes/:id/approve-customer-changes', auth, async (req, res, next) => {
  const client = await pool.connect();

  try {
    const quoteId = Number(req.params.id);

    if (!Number.isInteger(quoteId) || quoteId < 1) {
      return res.status(400).json({
        error: 'Invalid quote id.',
      });
    }

    await client.query('BEGIN');

    const quoteResult = await client.query(
      `SELECT *
       FROM quotes
       WHERE id = $1
       FOR UPDATE`,
      [quoteId],
    );

    const quote = quoteResult.rows[0];

    if (!quote) {
      await client.query('ROLLBACK');

      return res.status(404).json({
        error: 'Quote not found.',
      });
    }

    if (quote.approval_status !== 'pending') {
      await client.query('ROLLBACK');

      return res.status(400).json({
        error: 'This quote does not have customer changes awaiting approval.',
      });
    }

    const updatedResult = await client.query(
      `UPDATE quotes
       SET approval_status = 'approved',
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [quoteId],
    );

    await client.query(
      `INSERT INTO quote_portal_events (
         quote_id,
         event_type,
         actor_type,
         event_data
       )
       VALUES ($1, 'customer_changes_approved', 'staff', $2::jsonb)`,
      [
        quoteId,
        JSON.stringify({
          version: quote.current_version,
          approvedAt: new Date().toISOString(),
          approvedBy: req.session?.user?.email || null,
        }),
      ],
    );

    await client.query('COMMIT');

    res.json({
      ok: true,
      message: 'Customer changes approved.',
      quote: updatedResult.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});
app.get('/api/dashboard', auth, async (_req, res, next) => {
  try {
    const [yachts, experiences, addOns, packages, bookings, tasks, leads, pipeline, todayCharters, activity] = await Promise.all([
      pool.query('SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE active)::int active FROM yachts'),
      pool.query('SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE active)::int active FROM experiences'),
      pool.query('SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE active)::int active FROM add_ons'),
      pool.query('SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE active)::int active FROM packages'),
      pool.query("SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE departure_at::date = CURRENT_DATE AND status NOT IN ('cancelled','refunded'))::int today, COALESCE(SUM(subtotal) FILTER (WHERE date_trunc('month',departure_at)=date_trunc('month',CURRENT_DATE) AND status NOT IN ('cancelled','refunded')),0)::numeric revenue_month FROM bookings"),
      pool.query("SELECT COUNT(*) FILTER (WHERE status='open')::int open, COUNT(*) FILTER (WHERE status='open' AND due_at < NOW())::int overdue, COUNT(*) FILTER (WHERE status='open' AND due_at::date = CURRENT_DATE)::int due_today FROM sales_tasks"),
      pool.query("SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE status NOT IN ('won','lost'))::int open, COUNT(*) FILTER (WHERE status='new')::int new FROM leads"),
      pool.query("SELECT status,COUNT(*)::int count,COALESCE(SUM(estimated_value),0)::numeric value FROM leads GROUP BY status ORDER BY status"),
      pool.query(`SELECT b.id,b.confirmation_code,b.customer_name,b.departure_at,b.status,y.name yacht_name,e.name experience_name FROM bookings b JOIN yachts y ON y.id=b.yacht_id JOIN experiences e ON e.id=b.experience_id WHERE b.departure_at::date=CURRENT_DATE AND b.status NOT IN ('cancelled','refunded') ORDER BY b.departure_at`),
      pool.query(`SELECT a.*,l.customer_name lead_name,b.customer_name booking_name FROM activity_events a LEFT JOIN leads l ON l.id=a.lead_id LEFT JOIN bookings b ON b.id=a.booking_id ORDER BY a.created_at DESC LIMIT 10`)
    ]);
    res.json({ yachts:yachts.rows[0], experiences:experiences.rows[0], addOns:addOns.rows[0], packages:packages.rows[0], bookings:bookings.rows[0], tasks:tasks.rows[0], leads:leads.rows[0], pipeline:pipeline.rows, todayCharters:todayCharters.rows, activity:activity.rows, rezdyConfigured:Boolean(process.env.REZDY_API_KEY) });
  } catch (error) { next(error); }
});

app.get('/api/yachts', auth, async (_req, res, next) => { try { res.json((await pool.query('SELECT * FROM yachts ORDER BY capacity DESC,name')).rows); } catch (error) { next(error); } });
app.post('/api/yachts', auth, async (req, res, next) => {
  try {
    const y = req.body;
    if (!text(y.name) || !positiveInt(y.capacity)) return res.status(400).json({ error: 'Name and valid capacity are required.' });
    const result = await pool.query(`INSERT INTO yachts(name,description,capacity,home_marina,rezdy_product_id,rezdy_booking_url,amenities,active) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8) RETURNING *`, [text(y.name), text(y.description), Number(y.capacity), text(y.home_marina), text(y.rezdy_product_id), text(y.rezdy_booking_url), JSON.stringify(jsonArray(y.amenities)), bool(y.active)]);
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});
app.put('/api/yachts/:id', auth, async (req, res, next) => {
  try {
    const y = req.body;
    if (!text(y.name) || !positiveInt(y.capacity)) return res.status(400).json({ error: 'Name and valid capacity are required.' });
    const result = await pool.query(`UPDATE yachts SET name=$1,description=$2,capacity=$3,home_marina=$4,rezdy_product_id=$5,rezdy_booking_url=$6,amenities=$7::jsonb,active=$8,updated_at=NOW() WHERE id=$9 RETURNING *`, [text(y.name), text(y.description), Number(y.capacity), text(y.home_marina), text(y.rezdy_product_id), text(y.rezdy_booking_url), JSON.stringify(jsonArray(y.amenities)), bool(y.active), Number(req.params.id)]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Yacht not found.' });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});
app.get('/api/yachts/eligible/:guests', auth, async (req, res, next) => {
  try {
    const guests = Number(req.params.guests);
    if (!positiveInt(guests)) return res.status(400).json({ error: 'Enter a valid guest count.' });
    res.json((await pool.query('SELECT * FROM yachts WHERE active=TRUE AND capacity >= $1 ORDER BY capacity,name', [guests])).rows);
  } catch (error) { next(error); }
});

app.get('/api/experiences', auth, async (_req, res, next) => { try { res.json((await pool.query('SELECT * FROM experiences ORDER BY category,name')).rows); } catch (error) { next(error); } });
app.post('/api/experiences', auth, async (req, res, next) => {
  try {
    const x = req.body;
    if (!text(x.category) || !text(x.name)) return res.status(400).json({ error: 'Category and name are required.' });
    const result = await pool.query(`INSERT INTO experiences(category,name,duration_hours,description,active) VALUES($1,$2,$3,$4,$5) RETURNING *`, [text(x.category), text(x.name), numberOrNull(x.duration_hours), text(x.description), bool(x.active)]);
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});
app.put('/api/experiences/:id', auth, async (req, res, next) => {
  try {
    const x = req.body;
    if (!text(x.category) || !text(x.name)) return res.status(400).json({ error: 'Category and name are required.' });
    const result = await pool.query(`UPDATE experiences SET category=$1,name=$2,duration_hours=$3,description=$4,active=$5,updated_at=NOW() WHERE id=$6 RETURNING *`, [text(x.category), text(x.name), numberOrNull(x.duration_hours), text(x.description), bool(x.active), Number(req.params.id)]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Experience not found.' });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/add-ons', auth, async (_req, res, next) => { try { res.json((await pool.query('SELECT * FROM add_ons ORDER BY category,name')).rows); } catch (error) { next(error); } });
app.post('/api/add-ons', auth, async (req, res, next) => {
  try {
    const x = req.body;
    if (!text(x.category) || !text(x.name)) return res.status(400).json({ error: 'Category and name are required.' });
    const result = await pool.query(`INSERT INTO add_ons(category,name,pricing_type,price,all_charters,yacht_restrictions,active) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7) RETURNING *`, [text(x.category), text(x.name), text(x.pricing_type) || 'flat', numberOrNull(x.price), bool(x.all_charters), JSON.stringify(jsonArray(x.yacht_restrictions)), bool(x.active)]);
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});
app.put('/api/add-ons/:id', auth, async (req, res, next) => {
  try {
    const x = req.body;
    const result = await pool.query(`UPDATE add_ons SET category=$1,name=$2,pricing_type=$3,price=$4,all_charters=$5,yacht_restrictions=$6::jsonb,active=$7,updated_at=NOW() WHERE id=$8 RETURNING *`, [text(x.category), text(x.name), text(x.pricing_type), numberOrNull(x.price), bool(x.all_charters), JSON.stringify(jsonArray(x.yacht_restrictions)), bool(x.active), Number(req.params.id)]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Add-on not found.' });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/yacht-package-pricing', auth, async (_req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT ypp.*,
             p.name AS package_name,
             p.experience_id,
             e.name AS experience_name,
             y.name AS yacht_name,
             y.capacity AS yacht_capacity
      FROM yacht_package_pricing ypp
      JOIN packages p ON p.id = ypp.package_id
      JOIN experiences e ON e.id = p.experience_id
      JOIN yachts y ON y.id = ypp.yacht_id
      ORDER BY e.category, e.name, p.name, y.name
    `);
    res.json(result.rows);
  } catch (error) { next(error); }
});

app.post('/api/yacht-package-pricing', auth, async (req, res, next) => {
  try {
    const x = req.body;
    if (!positiveInt(x.package_id) || !positiveInt(x.yacht_id)) {
      return res.status(400).json({ error: 'Package and yacht are required.' });
    }
    const result = await pool.query(`
      INSERT INTO yacht_package_pricing(
        package_id,yacht_id,base_price,included_guests,additional_guest_price,
        additional_hour_price,deposit_type,deposit_value,active
      ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING *
    `, [
      Number(x.package_id), Number(x.yacht_id), Number(x.base_price || 0),
      Number(x.included_guests || 1), Number(x.additional_guest_price || 0),
      Number(x.additional_hour_price || 0), text(x.deposit_type) || 'percentage',
      Number(x.deposit_value || 0), bool(x.active)
    ]);
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});

app.put('/api/yacht-package-pricing/:id', auth, async (req, res, next) => {
  try {
    const x = req.body;
    const result = await pool.query(`
      UPDATE yacht_package_pricing
      SET package_id=$1,yacht_id=$2,base_price=$3,included_guests=$4,
          additional_guest_price=$5,additional_hour_price=$6,deposit_type=$7,
          deposit_value=$8,active=$9,updated_at=NOW()
      WHERE id=$10 RETURNING *
    `, [
      Number(x.package_id), Number(x.yacht_id), Number(x.base_price || 0),
      Number(x.included_guests || 1), Number(x.additional_guest_price || 0),
      Number(x.additional_hour_price || 0), text(x.deposit_type) || 'percentage',
      Number(x.deposit_value || 0), bool(x.active), Number(req.params.id)
    ]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Yacht package price not found.' });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/packages', auth, async (_req, res, next) => {
  try { res.json((await pool.query(`SELECT p.*,e.name experience_name,e.category experience_category FROM packages p JOIN experiences e ON e.id=p.experience_id ORDER BY e.category,e.name,p.name`)).rows); }
  catch (error) { next(error); }
});
app.post('/api/packages', auth, async (req, res, next) => {
  try {
    const p = req.body;
    if (!positiveInt(p.experience_id) || !text(p.name)) return res.status(400).json({ error: 'Experience and package name are required.' });
    const result = await pool.query(`INSERT INTO packages(experience_id,name,description,base_price,included_guests,additional_guest_price,deposit_type,deposit_value,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [Number(p.experience_id), text(p.name), text(p.description), Number(p.base_price || 0), Number(p.included_guests || 1), Number(p.additional_guest_price || 0), text(p.deposit_type) || 'percentage', Number(p.deposit_value || 0), bool(p.active)]);
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});
app.put('/api/packages/:id', auth, async (req, res, next) => {
  try {
    const p = req.body;
    const result = await pool.query(`UPDATE packages SET experience_id=$1,name=$2,description=$3,base_price=$4,included_guests=$5,additional_guest_price=$6,deposit_type=$7,deposit_value=$8,active=$9,updated_at=NOW() WHERE id=$10 RETURNING *`, [Number(p.experience_id), text(p.name), text(p.description), Number(p.base_price || 0), Number(p.included_guests || 1), Number(p.additional_guest_price || 0), text(p.deposit_type), Number(p.deposit_value || 0), bool(p.active), Number(req.params.id)]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Package not found.' });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/bookings', auth, async (_req, res, next) => {
  try {
    res.json((await pool.query(`SELECT b.*,y.name yacht_name,e.name experience_name,p.name package_name FROM bookings b JOIN yachts y ON y.id=b.yacht_id JOIN experiences e ON e.id=b.experience_id LEFT JOIN packages p ON p.id=b.package_id ORDER BY b.departure_at DESC`)).rows);
  } catch (error) { next(error); }
});
app.post('/api/pricing/preview', auth, async (req, res, next) => {
  try {
    const b = req.body;
    const [pkgResult, rulesResult, holidaysResult, paymentResult] = await Promise.all([
      b.package_id ? pool.query(`SELECT p.*, COALESCE(ypp.base_price,p.base_price) AS base_price, COALESCE(ypp.included_guests,p.included_guests) AS included_guests, COALESCE(ypp.additional_guest_price,p.additional_guest_price) AS additional_guest_price, COALESCE(ypp.deposit_type,p.deposit_type) AS deposit_type, COALESCE(ypp.deposit_value,p.deposit_value) AS deposit_value, COALESCE(ypp.additional_hour_price,0) AS additional_hour_price FROM packages p LEFT JOIN yacht_package_pricing ypp ON ypp.package_id=p.id AND ypp.yacht_id=$2 AND ypp.active=TRUE WHERE p.id=$1 AND p.active=TRUE`, [Number(b.package_id), Number(b.yacht_id || 0)]) : Promise.resolve({ rows: [] }),
      pool.query("SELECT * FROM business_rules WHERE active=TRUE AND rule_key='marina_fee_per_guest'"),
      pool.query('SELECT * FROM holiday_rules WHERE active=TRUE'),
      b.payment_method_id ? pool.query('SELECT * FROM payment_methods WHERE id=$1 AND active=TRUE', [Number(b.payment_method_id)]) : Promise.resolve({ rows: [] })
    ]);
    const pricing = calculateBookingPrice({
  pkg: pkgResult.rows[0],
  guestCount: Number(b.guest_count),
  adults: numeric(b.adults),
  children5Plus: numeric(b.children_5_plus),
  childrenUnder5: numeric(b.children_under_5),
  charterDate: b.departure_at,
  marinaFeePerGuest: numeric(rulesResult.rows[0]?.value_numeric || 20),
  holidayRules: holidaysResult.rows,
  paymentMethod: paymentResult.rows[0] || null,
  addOns: Array.isArray(b.add_ons) ? b.add_ons : [],
});
    res.json(pricing);
  } catch (error) { next(error); }
});

app.post('/api/bookings', auth, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const b = req.body;
    if (!text(b.customer_name) || !text(b.customer_email) || !positiveInt(b.experience_id) || !positiveInt(b.yacht_id) || !positiveInt(b.guest_count) || !text(b.departure_at)) return res.status(400).json({ error: 'Customer, experience, yacht, guest count, and departure are required.' });
    const ageTotal = numeric(b.adults) + numeric(b.children_5_plus) + numeric(b.children_under_5);
    if (ageTotal > 0 && ageTotal !== Number(b.guest_count)) return res.status(400).json({ error: 'Guest age breakdown must equal total guest count.' });
    const yacht = await client.query('SELECT capacity FROM yachts WHERE id=$1 AND active=TRUE', [Number(b.yacht_id)]);
    if (!yacht.rows[0]) return res.status(400).json({ error: 'Select an active yacht.' });
    if (Number(b.guest_count) > yacht.rows[0].capacity) return res.status(400).json({ error: 'Guest count exceeds the selected yacht capacity.' });
    const [pkgResult, rulesResult, holidaysResult, paymentResult, followUpRule] = await Promise.all([
      b.package_id ? client.query('SELECT * FROM packages WHERE id=$1 AND experience_id=$2 AND active=TRUE', [Number(b.package_id), Number(b.experience_id)]) : Promise.resolve({ rows: [] }),
      client.query("SELECT * FROM business_rules WHERE active=TRUE AND rule_key='marina_fee_per_guest'"),
      client.query('SELECT * FROM holiday_rules WHERE active=TRUE'),
      b.payment_method_id ? client.query('SELECT * FROM payment_methods WHERE id=$1 AND active=TRUE', [Number(b.payment_method_id)]) : Promise.resolve({ rows: [] }),
      client.query("SELECT value_numeric FROM business_rules WHERE active=TRUE AND rule_key='default_follow_up_hours'")
    ]);
    if (b.package_id && !pkgResult.rows[0]) return res.status(400).json({ error: 'Select a valid package for this experience.' });
    const pricing = calculateBookingPrice({
      pkg: pkgResult.rows[0], guestCount: Number(b.guest_count), adults: numeric(b.adults),
      children5Plus: numeric(b.children_5_plus), childrenUnder5: numeric(b.children_under_5),
      charterDate: b.departure_at, marinaFeePerGuest: numeric(rulesResult.rows[0]?.value_numeric || 20),
      holidayRules: holidaysResult.rows, paymentMethod: paymentResult.rows[0] || null
    });
    await client.query('BEGIN');
    const result = await client.query(`INSERT INTO bookings(confirmation_code,customer_name,customer_email,customer_phone,experience_id,package_id,yacht_id,guest_count,adults,children_5_plus,children_under_5,payment_method_id,departure_at,status,subtotal,deposit_due,balance_due,holiday_markup,marina_fee,processing_fee,add_on_total,pricing_snapshot,notes,rezdy_order_number) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::jsonb,$23,$24) RETURNING *`, [bookingCode(), text(b.customer_name), text(b.customer_email).toLowerCase(), text(b.customer_phone), Number(b.experience_id), b.package_id ? Number(b.package_id) : null, Number(b.yacht_id), Number(b.guest_count), numeric(b.adults), numeric(b.children_5_plus), numeric(b.children_under_5), b.payment_method_id ? Number(b.payment_method_id) : null, new Date(b.departure_at), text(b.status) || 'inquiry', pricing.subtotal, pricing.depositDue, pricing.balanceDue, pricing.holidayMarkup, pricing.marinaFee, pricing.processingFee, pricing.addOnTotal, JSON.stringify(pricing), text(b.notes), text(b.rezdy_order_number)]);
    if ((text(b.status) || 'inquiry') === 'inquiry') {
      const hours = numeric(followUpRule.rows[0]?.value_numeric || 24);
      await client.query(`INSERT INTO sales_tasks(booking_id,title,task_type,assigned_to,due_at,priority,notes) VALUES($1,$2,'follow_up',$3,NOW()+($4 || ' hours')::interval,'high',$5)`, [result.rows[0].id, `Follow up with ${text(b.customer_name)}`, text(b.assigned_to) || adminEmail, String(hours), 'Automatically created from new inquiry.']);
    }
    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); next(error); }
  finally { client.release(); }
});

app.put('/api/bookings/:id/status', auth, async (req, res, next) => {
  try {
    const result = await pool.query('UPDATE bookings SET status=$1,updated_at=NOW() WHERE id=$2 RETURNING *', [text(req.body.status), Number(req.params.id)]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Booking not found.' });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/quotes', auth, async (_req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT
        q.*,
        y.name AS yacht_name,
        e.name AS experience_name,
        p.name AS package_name
      FROM quotes q
      JOIN yachts y ON y.id = q.yacht_id
      JOIN experiences e ON e.id = q.experience_id
      LEFT JOIN packages p ON p.id = q.package_id
      ORDER BY q.created_at DESC
    `);

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});
app.post('/api/quotes', auth, async (req, res, next) => {
  try {
    const q = req.body;

    if (!text(q.customer_name)) {
      return res.status(400).json({ error: 'Customer name is required.' });
    }

    if (!numberOrNull(q.experience_id) || !numberOrNull(q.yacht_id)) {
      return res.status(400).json({
        error: 'Experience and yacht are required.'
      });
    }

    const result = await pool.query(
      `INSERT INTO quotes (
        quote_code,
        customer_name,
        customer_email,
        experience_id,
        yacht_id,
        guest_count,
        charter_at,
        created_by
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING *`,
      [
        `Q${Date.now()}`,
        text(q.customer_name),
        text(q.customer_email).toLowerCase(),
        numberOrNull(q.experience_id),
        numberOrNull(q.yacht_id),
        1,
        new Date(),
        adminEmail
      ]
    );


    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});
app.put('/api/quotes/:id', auth, async (req, res, next) => {
  try {

    const q = req.body;
    const quoteId = Number(req.params.id);

    const currentResult = await pool.query(
      'SELECT * FROM quotes WHERE id = $1',
      [quoteId]
    );

    const current = currentResult.rows[0];

    if (!current) {
      return res.status(404).json({ error: 'Quote not found.' });
    }

    const nextStatus = text(q.status) || current.status;

    const stopFollowUps = [
      'accepted',
      'declined',
      'expired',
      'converted'
    ].includes(nextStatus);

    const becomingSent =
      nextStatus === 'sent' &&
      current.status !== 'sent';
const quoteAddOnsResult = await pool.query(
  `SELECT
     qa.add_on_id,
     a.name,
     a.category,
     qa.quantity,
     qa.unit_price,
     qa.line_total,
     qa.calculated_unit_price,
     qa.price_overridden,
     qa.override_reason
   FROM quote_add_ons qa
   JOIN add_ons a
     ON a.id = qa.add_on_id
   WHERE qa.quote_id = $1
   ORDER BY a.category, a.name`,
  [quoteId]
);

const savedAddOns = quoteAddOnsResult.rows;

const savedAddOnTotal = savedAddOns.reduce(
  (sum, item) => sum + Number(item.line_total || 0),
  0
);

  const pricingSnapshot = {
  basePrice: numeric(q.base_price),
  extraGuestAmount: numeric(q.additional_guest_total),
  additionalHourTotal: numeric(q.additional_hour_total),
  transportationTotal: numeric(q.transportation_total),
  marinaFee: numeric(q.marina_fee),

  addOnTotal: savedAddOnTotal,
  addOns: savedAddOns.map((item) => ({
    addOnId: Number(item.add_on_id),
    name: item.name,
    category: item.category,
    quantity: Number(item.quantity || 0),
    unitPrice: Number(item.unit_price || 0),
    lineTotal: Number(item.line_total || 0),
    calculatedUnitPrice: Number(
      item.calculated_unit_price || 0
    ),
    priceOverridden: Boolean(item.price_overridden),
    overrideReason: item.override_reason || "",
  })),

  discountTotal: numeric(q.discount_total),
  subtotal: numeric(q.subtotal),
  depositDue: numeric(q.deposit_due),
  balanceDue: numeric(q.balance_due),
};

const result = await pool.query(
  `UPDATE quotes
   SET customer_name = $1,
       customer_email = $2,
       customer_phone = $3,
       experience_id = $4,
       package_id = $5,
       yacht_id = $6,
       guest_count = $7,
       adults = $8,
       children_5_plus = $9,
       children_under_5 = $10,
       payment_method_id = $11,
       charter_at = $12,
       valid_until = $13,
       status = $14,
       notes = $15,

       subtotal = $16,
       deposit_due = $17,
       balance_due = $18,
       discount_total = $19,
       pricing_snapshot = $20::jsonb,

       sent_at = CASE
         WHEN $21 THEN COALESCE(sent_at, NOW())
         ELSE sent_at
       END,

       next_follow_up_at = CASE
         WHEN $22 THEN NULL
         WHEN $21 THEN NOW() + INTERVAL '24 hours'
         ELSE next_follow_up_at
       END,

       follow_up_stage = CASE
         WHEN $22 THEN follow_up_stage
         WHEN $21 THEN 0
         ELSE follow_up_stage
       END,

       follow_up_enabled = CASE
         WHEN $22 THEN FALSE
         WHEN $21 THEN TRUE
         ELSE follow_up_enabled
       END,

       updated_at = NOW()

   WHERE id = $23
   RETURNING *`,
  [
    text(q.customer_name) || current.customer_name,
    text(q.customer_email).toLowerCase(),
    text(q.customer_phone),

    numberOrNull(q.experience_id) || current.experience_id,
    numberOrNull(q.package_id),
    numberOrNull(q.yacht_id) || current.yacht_id,

    numberOrNull(q.guest_count) || current.guest_count,
    numberOrNull(q.adults) ?? current.adults,
    numberOrNull(q.children_5_plus) ?? current.children_5_plus,
    numberOrNull(q.children_under_5) ?? current.children_under_5,

    numberOrNull(q.payment_method_id),

    q.charter_at
      ? new Date(q.charter_at)
      : current.charter_at,

    q.valid_until || current.valid_until,
    nextStatus,
    text(q.notes),

    numberOrNull(q.subtotal) ?? current.subtotal,
    numberOrNull(q.deposit_due) ?? current.deposit_due,
    numberOrNull(q.balance_due) ?? current.balance_due,
    numberOrNull(q.discount_total) ?? current.discount_total,

    JSON.stringify(pricingSnapshot),

    becomingSent,
    stopFollowUps,
    quoteId,
  ]
);

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});
app.get('/api/quotes/:id/add-ons', auth, async (req, res, next) => {
  try {
    const quoteId = Number(req.params.id);

    const result = await pool.query(
      `SELECT
         qa.add_on_id,
         a.name,
         a.category,
         a.pricing_type,
         a.price AS catalog_price,
         qa.quantity,
         qa.calculated_unit_price,
         qa.unit_price,
         qa.line_total,
         qa.price_overridden,
         qa.override_reason
       FROM quote_add_ons qa
       JOIN add_ons a
         ON a.id = qa.add_on_id
       WHERE qa.quote_id = $1
       ORDER BY a.category, a.name`,
      [quoteId],
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

app.put('/api/quotes/:id/add-ons', auth, async (req, res, next) => {
  const client = await pool.connect();

  try {
    const quoteId = Number(req.params.id);
    const items = Array.isArray(req.body.items)
      ? req.body.items
      : [];

    const quoteResult = await client.query(
      'SELECT id FROM quotes WHERE id = $1',
      [quoteId],
    );

    if (!quoteResult.rows[0]) {
      return res.status(404).json({
        error: 'Quote not found.',
      });
    }

    await client.query('BEGIN');

    await client.query(
      'DELETE FROM quote_add_ons WHERE quote_id = $1',
      [quoteId],
    );

    for (const item of items) {
      const addOnId = Number(item.add_on_id);
      const quantity = Number(item.quantity || 0);

      if (!Number.isInteger(addOnId) || addOnId < 1) {
        continue;
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        continue;
      }

      const catalogResult = await client.query(
        `SELECT id, price
         FROM add_ons
         WHERE id = $1
           AND active = TRUE`,
        [addOnId],
      );

      const catalog = catalogResult.rows[0];

      if (!catalog) {
        continue;
      }

      const calculatedUnitPrice =
        Number(catalog.price || 0);

      const requestedUnitPrice =
        item.unit_price === '' ||
        item.unit_price == null
          ? calculatedUnitPrice
          : Number(item.unit_price);

      const finalUnitPrice =
        Number.isFinite(requestedUnitPrice)
          ? requestedUnitPrice
          : calculatedUnitPrice;

      const overridden =
        Math.abs(
          finalUnitPrice - calculatedUnitPrice
        ) > 0.009;

      const lineTotal =
        Math.round(
          quantity * finalUnitPrice * 100,
        ) / 100;

      await client.query(
        `INSERT INTO quote_add_ons (
           quote_id,
           add_on_id,
           quantity,
           calculated_unit_price,
           unit_price,
           line_total,
           price_overridden,
           override_reason
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          quoteId,
          addOnId,
          quantity,
          calculatedUnitPrice,
          finalUnitPrice,
          lineTotal,
          overridden,
          text(item.override_reason),
        ],
      );
    }

    await client.query('COMMIT');

    const saved = await client.query(
      `SELECT
         qa.add_on_id,
         a.name,
         a.category,
         a.pricing_type,
         a.price AS catalog_price,
         qa.quantity,
         qa.calculated_unit_price,
         qa.unit_price,
         qa.line_total,
         qa.price_overridden,
         qa.override_reason
       FROM quote_add_ons qa
       JOIN add_ons a
         ON a.id = qa.add_on_id
       WHERE qa.quote_id = $1
       ORDER BY a.category, a.name`,
      [quoteId],
    );

    res.json(saved.rows);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});
app.post('/api/quotes/:id/convert', auth, async (req, res, next) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const quoteResult = await client.query(
      `SELECT *
       FROM quotes
       WHERE id = $1
       FOR UPDATE`,
      [Number(req.params.id)]
    );

    const quote = quoteResult.rows[0];

    if (!quote) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Quote not found.' });
    }

    if (quote.status === 'converted') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This quote has already been converted.' });
    }

    const confirmationCode = `H2OH-${Date.now()}`;

    const bookingResult = await client.query(
      `INSERT INTO bookings (
        confirmation_code,
        customer_name,
        customer_email,
        customer_phone,
        experience_id,
        package_id,
        yacht_id,
        guest_count,
        departure_at,
        status,
        subtotal,
        deposit_due,
        balance_due,
        notes,
        adults,
        children_5_plus,
        children_under_5,
        payment_method_id,
        pricing_snapshot
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,
        'inquiry',$10,$11,$12,$13,$14,$15,$16,$17,$18
      )
      RETURNING *`,
      [
        confirmationCode,
        quote.customer_name,
        quote.customer_email,
        quote.customer_phone,
        quote.experience_id,
        quote.package_id,
        quote.yacht_id,
        quote.guest_count,
        quote.charter_at,
        quote.subtotal,
        quote.deposit_due,
        quote.balance_due,
        quote.notes,
        quote.adults,
        quote.children_5_plus,
        quote.children_under_5,
        quote.payment_method_id,
        quote.pricing_snapshot
      ]
    );

    const booking = bookingResult.rows[0];

    await client.query(
      `INSERT INTO booking_add_ons (
        booking_id,
        add_on_id,
        quantity,
        unit_price
      )
      SELECT
        $1,
        add_on_id,
        quantity,
        unit_price
      FROM quote_add_ons
      WHERE quote_id = $2`,
      [booking.id, quote.id]
    );

    await client.query(
      `UPDATE quotes
       SET status = 'converted',
           updated_at = NOW()
       WHERE id = $1`,
      [quote.id]
    );

    await client.query('COMMIT');

    res.status(201).json({
      booking,
      quote_id: quote.id
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});
app.get('/api/leads', auth, async (_req, res, next) => {
  try { res.json((await pool.query(`SELECT l.*,COUNT(t.id) FILTER (WHERE t.status='open')::int open_tasks FROM leads l LEFT JOIN sales_tasks t ON t.lead_id=l.id GROUP BY l.id ORDER BY CASE l.status WHEN 'new' THEN 0 WHEN 'follow_up' THEN 1 WHEN 'quote_sent' THEN 2 ELSE 3 END,l.updated_at DESC`)).rows); }
  catch (error) { next(error); }
});
app.post('/api/leads', auth, async (req, res, next) => {
  const client=await pool.connect();
  try {
    const l=req.body;
    if(!text(l.customer_name)) return res.status(400).json({error:'Customer name is required.'});
    await client.query('BEGIN');
    const result=await client.query(`INSERT INTO leads(customer_name,customer_email,customer_phone,event_type,requested_date,guest_count,source,assigned_to,status,estimated_value,lost_reason,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,[text(l.customer_name),text(l.customer_email).toLowerCase(),text(l.customer_phone),text(l.event_type)||'private_charter',l.requested_date||null,numberOrNull(l.guest_count),text(l.source)||'website',text(l.assigned_to)||adminEmail,text(l.status)||'new',numeric(l.estimated_value),text(l.lost_reason),text(l.notes)]);
    const lead=result.rows[0];
    await client.query(`INSERT INTO activity_events(lead_id,event_type,title,details,actor) VALUES($1,'inquiry',$2,$3,$4)`,[lead.id,`New inquiry from ${lead.customer_name}`,lead.notes,adminEmail]);
   const hours=(await client.query("SELECT value_numeric FROM business_rules WHERE active = TRUE AND rule_key = 'default_follow_up_hours'")).rows[0]?.value_numeric || 24;
    await client.query(`INSERT INTO sales_tasks(lead_id,title,task_type,assigned_to,due_at,priority,notes) VALUES($1,$2,'follow_up',$3,NOW()+($4 || ' hours')::interval,'high','Automatically created from new lead.')`,[lead.id,`Follow up with ${lead.customer_name}`,lead.assigned_to,String(hours)]);
    await client.query('COMMIT'); res.status(201).json(lead);
  } catch(error){ await client.query('ROLLBACK').catch(()=>{}); next(error); } finally{client.release();}
});
app.put('/api/leads/:id', auth, async (req,res,next)=>{
  const client=await pool.connect();
  try { const l=req.body; await client.query('BEGIN'); const previous=(await client.query('SELECT * FROM leads WHERE id=$1',[Number(req.params.id)])).rows[0]; if(!previous){await client.query('ROLLBACK');return res.status(404).json({error:'Lead not found.'});}
    const result=await client.query(`UPDATE leads SET customer_name=$1,customer_email=$2,customer_phone=$3,event_type=$4,requested_date=$5,guest_count=$6,source=$7,assigned_to=$8,status=$9,estimated_value=$10,lost_reason=$11,notes=$12,updated_at=NOW() WHERE id=$13 RETURNING *`,[text(l.customer_name),text(l.customer_email).toLowerCase(),text(l.customer_phone),text(l.event_type),l.requested_date||null,numberOrNull(l.guest_count),text(l.source),text(l.assigned_to)||adminEmail,text(l.status),numeric(l.estimated_value),text(l.lost_reason),text(l.notes),Number(req.params.id)]);
    if(previous.status!==result.rows[0].status) await client.query(`INSERT INTO activity_events(lead_id,event_type,title,details,actor) VALUES($1,'status_change',$2,$3,$4)`,[result.rows[0].id,`Lead moved to ${result.rows[0].status}`,`Previous status: ${previous.status}`,adminEmail]);
    await client.query('COMMIT');res.json(result.rows[0]);
  } catch(error){await client.query('ROLLBACK').catch(()=>{});next(error);} finally{client.release();}
});
app.get('/api/activity', auth, async (req,res,next)=>{ try { const leadId=numberOrNull(req.query.lead_id); const result=await pool.query(`SELECT a.*,l.customer_name lead_name,b.customer_name booking_name FROM activity_events a LEFT JOIN leads l ON l.id=a.lead_id LEFT JOIN bookings b ON b.id=a.booking_id WHERE ($1::int IS NULL OR a.lead_id=$1) ORDER BY a.created_at DESC LIMIT 100`,[leadId]);res.json(result.rows);}catch(error){next(error);} });
app.post('/api/activity', auth, async (req,res,next)=>{ try { const a=req.body;if(!text(a.title))return res.status(400).json({error:'Activity title is required.'});const result=await pool.query(`INSERT INTO activity_events(lead_id,booking_id,event_type,title,details,actor) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,[numberOrNull(a.lead_id),numberOrNull(a.booking_id),text(a.event_type)||'note',text(a.title),text(a.details),text(a.actor)||adminEmail]);res.status(201).json(result.rows[0]);}catch(error){next(error);} });

app.get('/api/business-rules', auth, async (_req, res, next) => { try { res.json((await pool.query('SELECT * FROM business_rules ORDER BY label')).rows); } catch (error) { next(error); } });
app.put('/api/business-rules/:id', auth, async (req, res, next) => { try { const r=req.body; const result=await pool.query('UPDATE business_rules SET label=$1,value_numeric=$2,value_text=$3,description=$4,active=$5,updated_at=NOW() WHERE id=$6 RETURNING *',[text(r.label),numberOrNull(r.value_numeric),text(r.value_text),text(r.description),bool(r.active),Number(req.params.id)]); res.json(result.rows[0]); } catch(error){ next(error); } });
app.get('/api/holiday-rules', auth, async (_req, res, next) => { try { res.json((await pool.query('SELECT * FROM holiday_rules ORDER BY month,day')).rows); } catch (error) { next(error); } });
app.put('/api/holiday-rules/:id', auth, async (req, res, next) => { try { const r=req.body; const result=await pool.query('UPDATE holiday_rules SET name=$1,month=$2,day=$3,markup_percent=$4,active=$5,updated_at=NOW() WHERE id=$6 RETURNING *',[text(r.name),Number(r.month),Number(r.day),Number(r.markup_percent),bool(r.active),Number(req.params.id)]); res.json(result.rows[0]); } catch(error){ next(error); } });
app.get('/api/payment-methods', auth, async (_req, res, next) => { try { res.json((await pool.query('SELECT * FROM payment_methods ORDER BY name')).rows); } catch (error) { next(error); } });
app.put('/api/payment-methods/:id', auth, async (req, res, next) => { try { const r=req.body; const result=await pool.query('UPDATE payment_methods SET name=$1,fee_type=$2,fee_value=$3,active=$4,updated_at=NOW() WHERE id=$5 RETURNING *',[text(r.name),text(r.fee_type),Number(r.fee_value),bool(r.active),Number(req.params.id)]); res.json(result.rows[0]); } catch(error){ next(error); } });
app.get('/api/tasks', auth, async (_req, res, next) => { try { res.json((await pool.query(`SELECT t.*,b.confirmation_code,COALESCE(b.customer_name,l.customer_name) customer_name,l.customer_name lead_name FROM sales_tasks t LEFT JOIN bookings b ON b.id=t.booking_id LEFT JOIN leads l ON l.id=t.lead_id ORDER BY CASE WHEN t.status='open' THEN 0 ELSE 1 END,t.due_at`)).rows); } catch(error){ next(error); } });
app.post('/api/tasks', auth, async (req,res,next)=>{ try { const t=req.body; if(!text(t.title)||!text(t.due_at)) return res.status(400).json({error:'Title and due date are required.'}); const result=await pool.query(`INSERT INTO sales_tasks(booking_id,lead_id,title,task_type,assigned_to,due_at,priority,status,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,[numberOrNull(t.booking_id),numberOrNull(t.lead_id),text(t.title),text(t.task_type)||'follow_up',text(t.assigned_to)||adminEmail,new Date(t.due_at),text(t.priority)||'normal',text(t.status)||'open',text(t.notes)]); res.status(201).json(result.rows[0]); } catch(error){ next(error); } });
app.put('/api/tasks/:id', auth, async (req,res,next)=>{ try { const t=req.body; const completed=text(t.status)==='completed'; const result=await pool.query(`UPDATE sales_tasks SET title=$1,task_type=$2,assigned_to=$3,due_at=$4,priority=$5,status=$6,notes=$7,completed_at=CASE WHEN $8 THEN COALESCE(completed_at,NOW()) ELSE NULL END,updated_at=NOW() WHERE id=$9 RETURNING *`,[text(t.title),text(t.task_type),text(t.assigned_to),new Date(t.due_at),text(t.priority),text(t.status),text(t.notes),completed,Number(req.params.id)]); res.json(result.rows[0]); } catch(error){ next(error); } });

app.get('{*splat}', (_req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));
app.use((err, _req, res, _next) => {
  console.error(err);
  const duplicate = err.code === '23505';
  const invalid = err.code === '23514' || err.code === '22P02';
  res.status(duplicate ? 409 : invalid ? 400 : 500).json({ error: duplicate ? 'That record already exists.' : invalid ? 'One or more values are invalid.' : 'The application encountered an error.' });
});
app.listen(port, '0.0.0.0', () => console.log(`H2OH Command Center running on ${port}`));
