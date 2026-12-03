# USOF

A complete social platform project for publishing posts, comments, likes, subscriptions, and notifications. The project includes:

- backend API on Node.js + Express
- frontend on React + Vite
- MySQL integration
- JWT authentication
- avatar and image uploads
- user roles and admin capabilities

## Project structure

```text
.
├── API/                      # backend
│   ├── controllers/
│   ├── database/
│   ├── middlewares/
│   ├── models/
│   ├── routes/
│   ├── uploads/
│   ├── utils/
│   ├── index.js
│   ├── package.json
│   ├── README.md
│   └── .env.example
├── Web/                      # frontend
│   ├── src/
│   ├── public/
│   ├── package.json
│   ├── vite.config.js
│   └── index.html
├── README.md                 # this file
└── .gitignore
```

## Requirements

- Node.js 18+
- npm
- MySQL 8+
- Git
- For email notifications: Gmail with an App Password (optional, but required for registration/password reset flows)

## Environment setup

### 1. Install dependencies

Run this in each directory:

```bash
cd API
npm install
```

```bash
cd ../Web
npm install
```

### 2. Configure environment variables

Create a `.env` file in the `API` folder based on `.env.example`:

```bash
cd API
copy .env.example .env
```

On Linux/macOS:

```bash
cp .env.example .env
```

Fill in your values:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=usof
DB_PORT=3306

SMTP_USER=your_gmail_address@gmail.com
SMTP_PASS=your_gmail_app_password

ACCESS_TOKEN_SECRET=replace_with_a_long_random_secret
```

Important notes:

- `DB_PASSWORD` — MySQL password
- `DB_NAME` — database name the project will create automatically
- `SMTP_PASS` — Google App Password, not your regular Gmail password
- `ACCESS_TOKEN_SECRET` — long random secret key for JWT signing

To generate a secret key:

```bash
node -p "require('crypto').randomBytes(64).toString('hex')"
```

## Running the project

### Backend API

In a terminal:

```bash
cd API
npm run dev
```

Once started, the API will be available at:

```text
http://localhost:3000
```

All routes are under the `/api` prefix.

### Frontend Web

In a separate terminal:

```bash
cd Web
npm run dev
```

Once started, the frontend will be available at:

```text
http://localhost:5173
```

## What happens when the API starts

On startup, the server:

- connects to MySQL;
- creates the `DB_NAME` database if it does not exist;
- creates tables from `API/database/db.sql` if they are missing;
- adds missing columns/indexes when needed;
- loads seed data if the database is empty.

## Default ports

- Backend: `http://localhost:3000`
- Frontend: `http://localhost:5173`

## Useful links

- API documentation: `API/README.md`
- Frontend app: `Web/`

## Typical run flow

Usually, you start it like this:

```bash
# Terminal 1
cd API
npm run dev

# Terminal 2
cd Web
npm run dev
```

Then open:

```text
http://localhost:5173
```

and use the application through the UI.

## Common issues

### MySQL is not running

Make sure your MySQL server is running locally and available at `localhost:3306`.

### Gmail/email issue

If email features do not work, check:

- `SMTP_USER` is correct
- Google App Password is configured
- `SMTP_PASS` is correct

### 403 / CORS errors

Frontend and backend must be running on the correct addresses:

- API: `http://localhost:3000`
- Frontend: `http://localhost:5173`

If you change ports, update the CORS configuration and frontend URLs accordingly.
