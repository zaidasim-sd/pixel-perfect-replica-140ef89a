# Production Flow

Production Flow is a browser-local concept preview for coordinating leather production checks, operator coverage, escalation, and tannery-to-garment handovers.

## Development

```sh
npm install
npm run dev
```

## Vercel deployment

The Vercel project should import this repository with the project root set to the repository root and the TanStack Start framework preset. The Nitro Vite plugin builds the server output for Vercel. Once the repository is connected to Vercel, each push to `main` triggers a production deployment automatically.

To deploy manually, run `npx vercel --prod` from the repository root after linking the project with `npx vercel link`.

The application uses fictional data only. No production equipment, external notifications, or staff records are connected.
