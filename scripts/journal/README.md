# Publishing on Ravzzy

The source of each story is a trusted HTML fragment in this directory. Copy an existing .html.in file to a new lowercase hyphenated slug. In the first line set the JSON title, topic, date with UTC offset, and cover filename. Write the content below it without a second title. Store images in blog/media and reference them with /blog/media/filename.webp. Do not paste external scripts or tracking pixels.

Run python3 scripts/build_journal.py from the repository. Review blogs.html, the new blog/<slug>/index.html, blog/feed.xml and sitemap.xml. Commit source and generated files together. The existing Pages workflow rebuilds on main and no longer fetches Medium. The old Medium JSON and helper are retained for historical reference only. If deleting or renaming an article, remove its old generated directory and consider a redirect.

Narration uses speechSynthesis after the reader clicks Listen. Voices and whether they process speech locally depend on the browser and OS. Pause cancels the current short phrase and resumes from its beginning. Source code blocks and images are skipped. The avatar uses the homepage character in a 10 by 6 WebP sprite. No third-party recordings or audio service credentials are embedded.
