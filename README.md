# Guild Manager — Backend

REST API for **Guild Manager**, built with Node.js and Express.

## Features

- User registration and login with JWT and bcrypt
- Guilds, users and quests routes
- File uploads with Multer
- MongoDB (Mongoose) and MySQL (mysql2)

## Running locally

1. Install the dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in the MySQL, MongoDB and JWT settings.
3. Start the server:

   ```bash
   npm run dev   # with nodemon
   npm start     # without nodemon
   ```

The API runs on `http://localhost:3000`.

## Tech

Node.js · Express 5 · MongoDB/Mongoose · MySQL · JWT · Multer
