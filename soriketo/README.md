# Soriketo website

Copy the `soriketo/` folder into the root of the ravzzy.com website repository and deploy through its existing workflow. It serves the landing page at `/soriketo/`. The page uses the Koinmi site’s local Noto Sans KR fonts and includes their license. No build step is required.

The app already links to `/soriketo/#privacy-policy` and `/soriketo/#support`. Keep those anchors when updating the page. To include the page in your sitemap, add `https://www.ravzzy.com/soriketo/`.

The public [App Store listing](https://apps.apple.com/us/app/soriketo/id6836763438) is linked directly in the HTML. The download buttons work without JavaScript. The page also includes the iOS Smart App Banner metadata.

The four gallery choices each have a light and dark screenshot. The eight images are optimized WebP exports from the supplied iPhone captures with the status bar cropped. The app logo and the social sharing image are included.

The FAQ lives at `#support` and retains the in-app support link. Its answers follow the Settings labels in the current Soriketo build.

The `read/` directory is the shared article fallback. See
`UNIVERSAL-LINKS.md` at the archive root for the association file and deployment checks.

Version 1.4.0 adds five original WebP captures in the hero and #new section. Keep the existing read/ routes, preview Worker and domain association in place. The archive only updates the static site.
