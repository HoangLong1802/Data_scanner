# Social Data Scanner

Phase 1 Chrome Extension UI foundation. The interface is Facebook-only and uses clearly labeled DEMO data for source examples, dashboard charts, and sample activity. No Facebook account is connected and no extraction or API request is performed.

## Requirements

- Node.js 20+
- Google Chrome

## Install and build

```bash
npm install
npm run typecheck
npm run build
```

Load the generated `dist/` directory from `chrome://extensions` with Developer mode enabled.

The current UI reads existing local records from IndexedDB. API connections, OAuth, and data extraction are not part of Phase 1.
