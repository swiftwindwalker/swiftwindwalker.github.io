# Soriketo website

Copy the `soriketo/` folder into the root of the ravzzy.com website repository and deploy through its existing workflow. It serves the landing page at `/soriketo/`. The page uses the Koinmi site’s local Noto Sans KR fonts and includes their license. No build step is required.

The app already links to `/soriketo/#privacy-policy` and `/soriketo/#support`. Keep those anchors when updating the page. To include the page in your sitemap, add `https://www.ravzzy.com/soriketo/`.

The public [App Store listing](https://apps.apple.com/app/apple-store/id6836763438?pt=129805434&ct=ravzzy.com&mt=8) is linked directly in the HTML. The download buttons work without JavaScript. The page also includes the iOS Smart App Banner metadata.

The four gallery choices each have a light and dark screenshot. The eight images are optimized WebP exports from the supplied iPhone captures with the status bar cropped. The app logo and the social sharing image are included.

The FAQ lives at `#support` and retains the in-app support link. Its answers follow the Settings labels in the current Soriketo build.

The `read/` directory is the shared article fallback. See
`UNIVERSAL-LINKS.md` at the archive root for the association file and deployment checks.

Version 1.4.3 showcases quick settings, full-screen scrolling, offline voices, topic and source management, headline sizing and skip options. The six new screens retain the original status bars with the active call hidden by CSS. The official Apple badge is bundled locally. Keep the existing preview Worker and domain association in place. Update any separately hosted Worker download links to the same campaign URL.

Fix 7 integrates the Safari companion with the existing shared article fallback. Publish the shared script under read/ before updating the separately hosted preview Worker. See DEPLOY-FIX7.md in the enclosing delivery package.

## Safari on Mac
Replace the existing soriketo directory in the site repository. Keep the canonical URL, anchors, association file and Worker routes. No Worker deployment is needed for this change. Mac listing 6854302317 must be available before public launch. Check #mac, both films, swipe, arrow and pause controls, #privacy-policy, #support and /read/ in Safari on desktop and mobile. Confirm production logging/retention and publisher permissions before publishing. Muted looping demos play in view unless reduced motion is enabled. The equal-size store links use custom device icons.
