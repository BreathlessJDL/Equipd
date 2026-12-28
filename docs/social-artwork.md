# Equipd Option 2 artwork

Local preview needs Chrome, the project dependencies and the existing public Supabase URL and anon key in .env.local. Run from the project root with a public slug, expected asking price in pence, selected photo filename and local output folder. For example, the 28 December review used

```sh
node scripts/preview-social-artwork.mjs matrix-30-series-tf30-4f04b945 35200 dd8df939-3b51-4b56-9736-e99ba7a4a969.jpg reports/buyer-acquisition/daily/2026-12-28/generator
node --test scripts/test-social-artwork.mjs
```

The preview runs the actual handler in process for each file. It writes four PNGs and a contact sheet locally. The example will stop working once the listing reaches 30 days or its stock, price or selected image changes. Use the offline test after expiry.

## Future integration

The function stays off unless SOCIAL_ARTWORK_ENABLED=true. No scheduler, Planable client or uploads are included. Use a Linux Vercel preview with Node 24 to check Chromium startup, bundled fonts, logo, output dimensions and arrow glyphs before enabling production. Configure request rate limits before exposing the renderer. When enabled, anyone with matching public parameters can render eligible listings.

GET /api/social-artwork?slug=SLUG&price=PENCE&photo=FILENAME&format=FORMAT

- instagram returns 1080 × 1350. tiktok-1, tiktok-2 and tiktok-3 each return 1080 × 1920 in slide order.
- tiktok.mp4 renders those three slides as a 15-second vertical H.264 video with the approved Option 06 Afterburn instrumental from the Matrix review. Use this single file in Planable without additional music. Local video tests require ffmpeg and ffprobe on PATH. The Linux production function bundles its encoder and the original AAC mix.
- Before importing video, request the same URL with &prepare=1 and verify a subsequent request returns a JSON hit. Import the MP4 without the preparation parameter. Completed videos are cached for five minutes per deployment, listing revision and photo path. Each request still checks stock and price. A photo overwritten in place without a listing revision may take five minutes to refresh.
- Use one reviewed photo filename from the listing-images bucket. The renderer checks the filename against the selected listing, without accepting an external URL. Review the crop, rights, personal details and category tips before using any output. Treadmill copy assumes adjustable incline. Cross trainers have their own checks. Other categories use general condition and fit checks.
- The upstream shortlist remains responsible for seller exclusions, demand signals and prioritising stock under 14 days. Recheck availability before posting. Imported copies cannot be recalled by this endpoint.
- Hold the draft if any file fails. A 400 indicates invalid inputs, 404 a disabled or ineligible request, 422 an oversized output, and 502/503 a rendering or upstream failure. Never substitute raw images.
