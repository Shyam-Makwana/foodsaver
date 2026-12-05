# FoodSaver

Live at [foodsaver.shyammakwana.com](https://foodsaver.shyammakwana.com)

A lot of good food from weddings, parties, canteens and restaurants gets thrown away every night in India. FoodSaver connects people who have extra food with NGOs and people nearby who need it, before it goes bad.

It started as my bachelor's project.

## How it works

1. A donor posts the food with a photo, how many people it feeds and when it is good until.
2. NGOs and people nearby find it on a map or a list and ask for a pickup time.
3. The donor accepts one request. Only then does that person see the exact address and phone number.
4. The donor confirms the pickup, and the meals count on the leaderboard.

You can try it without signing up. Use "Try as donor" or "Try as NGO" on the login page. The demo data resets every night.

## What is inside

* React and Vite for the app
* Cloudflare Workers with Hono for the API
* Cloudflare D1 for the database and R2 for photos
* Leaflet with OpenStreetMap for maps
* Brevo for emails

Pins on the map are moved about 300 metres on purpose, so no one sees a home address until a request is accepted. Food that is not picked up in time expires on its own.

## Run it locally

You need Node 24.

```
npm install
npm run db:migrate
npm run dev
```

Then open http://localhost:5173. Emails are only sent if you put a `BREVO_API_KEY` in a `.env` file. Without it everything still works and notifications stay in the app.

## Deploy

```
npm run db:migrate:remote
npm run deploy
```

Demo photos are from Unsplash, by Kalyani Akella, Barun Ghosh, Shreyak Singh, Mustafa Fatemi, Jaikishan Patel, Rimsha Noor, Pavan Reddy, Wesual Click, Mario Raj, Kalindu Waranga, Dhruval Upadhyay and Zoshua Colah.
