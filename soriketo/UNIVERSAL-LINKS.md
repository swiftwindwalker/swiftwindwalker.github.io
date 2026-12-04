# Deploy Soriketo shared article links

The package contains the Soriketo landing page, the new browser fallback at
`/soriketo/read/`, and the Apple association file for `www.ravzzy.com`.

1. In the website repository, deploy the `soriketo/read/` directory. The
   fallback uses the adjacent Soriketo stylesheet and icon. The package also
   includes the existing landing page and assets for a full deploy.
2. Look for an existing `.well-known/apple-app-site-association` in the website
   repository and on the live host. If present, add the Soriketo entry from the
   included file to its `applinks.details` array. Preserve other app entries and
   other association features. If absent, place the included file under
   `.well-known/` at the **site root**, beside the `soriketo/` folder.
3. Verify the public endpoints after deployment. The association endpoint must
   serve the extensionless file over HTTPS with status 200,
   `Content-Type: application/json`, and no redirects or authentication.
   Configure that header in your existing hosting setup if needed.

   ```sh
   curl -i https://www.ravzzy.com/.well-known/apple-app-site-association
   curl -I https://www.ravzzy.com/soriketo/read/
   ```

4. In Xcode, open **Soriketo → Signing & Capabilities** and confirm the app
   target has **Associated Domains** with `applinks:www.ravzzy.com`. Use your
   existing signing team. The association identifies `52P9KY2FXM.com.soriketo.preview`,
   matching the project. Check that the signed app’s application identifier
   matches that value before submitting.
5. Install the updated build on an iPhone. Share an article from Soriketo and
   tap the link from Messages or Notes. Test with the app closed, with it open,
   and after first-launch topic setup. Test the same link on a device without
   Soriketo to verify the App Store and publisher buttons. If Safari retains a
   preference to stay on the website, retest from Messages or Notes.

The publisher URL is carried in the link fragment. The fallback decodes it
locally for the optional publisher button. A recipient who installs the app
from the fallback needs to tap the original shared link again.
