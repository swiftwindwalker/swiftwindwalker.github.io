"""Generate the public journal, article pages, feed and sitemap from trusted local stories."""
from pathlib import Path
from datetime import datetime
from email.utils import format_datetime
from html import escape as esc, unescape
import re, json, os

os.chdir(Path(__file__).resolve().parents[1])
root='https://www.ravzzy.com'
source=Path('scripts/journal')
header=(source/'header.inc').read_text()
for name in ('navbar','sidebar'):
    menu=Path('html',name+'.html').read_text().strip()
    header=header.replace('{{'+name+'}}',menu.replace('href="/blogs.html"', 'href="/blogs.html" aria-current="page"'))
comments=json.loads((source/'comments.json').read_text())
def media(name):
    path=name if name.startswith('/') else '/blog/media/'+name
    assert path.startswith(('/blog/media/','/soriketo/assets/','/koinmi/assets/'))
    assert '..' not in Path(path).parts and Path(path[1:]).is_file(),path
    return path

posts=[]
def text(s):
    return ' '.join(unescape(re.sub('<[^>]*>',' ',s)).split())

for path in sorted(source.glob('*.html.in')):
    slug=path.name[:-8]
    assert re.fullmatch('[a-z0-9-]+',slug)
    info,body=path.read_text().split('\n',1)
    p=json.loads(info.removeprefix('<!-- ').removesuffix(' -->'))
    date=datetime.fromisoformat(p['date'])
    assert date.tzinfo and media(p['cover'])
    # Some readers take the first inline image instead of the RSS thumbnail.
    cover=media(p['cover'])
    first=re.search(r'<img\b[^>]*?\bsrc="([^"]+)"',body)
    if not first or first[1]!=cover:
        alt=esc(p.get('coverAlt',''))
        body=f'<figure class="illustration"><img src="{cover}" alt="{alt}"></figure>\n'+body
    for img in re.findall(r'<img[^>]+src="([^"]+)"',body):
        media(img)
    body=body.replace('<img ','<img decoding="async" loading="lazy" ')
    if p.get('coverAlt'):
        body=body.replace('loading="lazy"', 'loading="eager"', 1)
    paragraph=text(re.search('<p>(.*?)</p>',body,re.S)[1])
    summary=paragraph if len(paragraph)<170 else paragraph[:163].rsplit(' ',1)[0]+'…'
    p.update(url='/blog/'+slug+'/',body=body,summary=esc(p.get('description',summary)),title=esc(p['title']),
             topic=esc(p['topic']),stamp=date,day=date.strftime('%d %b %Y'),minutes=max(1,round(len(text(body).split())/210)))
    posts.append(p)
posts.sort(key=lambda p:p['stamp'], reverse=True)
def page(url,title,desc,cover,body,post=None):
    kind='article' if post else 'website'
    data={'@context':'https://schema.org','@type':'BlogPosting' if post else 'Blog',
          'url':root+url,'name':unescape(title),'description':unescape(desc),
          'image':root+media(cover),
          'author':{'@type':'Person','name':'Ravzzy','url':root+'/'}}
    if post:
        data.update(headline=unescape(title), datePublished=post['date'],
                    articleSection=unescape(post['topic']),mainEntityOfPage=root+url,
                    isPartOf={'@type':'Blog','url':root+'/blogs.html','name':'The Journal'})
    else:
        data['blogPost']=[{'@type':'BlogPosting','url':root+a['url'],
                           'headline':unescape(a['title']),'datePublished':a['date'],
                           'image':root+media(a['cover']),'author':data['author']} for a in posts]
    schema=json.dumps(data,ensure_ascii=False).replace('<',r'\u003c')
    return f'''<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | Ravzzy</title>
<meta name="description" content="{desc}">
<meta name="robots" content="index,follow,max-image-preview:large">
<script type="application/ld+json">{schema}</script>
<link rel="canonical" href="{root}{url}">
<link rel="alternate" type="application/rss+xml" title="Ravzzy Journal" href="/blog/feed.xml">
<meta property="og:type" content="{kind}">
<meta property="og:url" content="{root}{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{root}{media(cover)}">
<meta name="twitter:card" content="summary_large_image">
{header}<main>{body}</main>
<footer><a href="/blogs.html">The Journal</a><a href="/blog/feed.xml">RSS ↗</a><a href="/my-apps.html">My Apps ↗</a><a href="/social.html">Social ↗</a><a href="#top">Back to top ↑</a></footer>
</body></html>'''.replace('<body>','<body id="top">')

host='''<div class="portrait"><div class="sun"></div><button class="host" aria-label="Animate Ravzzy. Drag or use arrow keys to turn"></button></div>'''
# The visible stories reuse these slots in reading order after filtering.
layout=('lead','side','side','feature','pair','pair','brief','brief')
def card(p,i):
    return f'''<a class="entry {layout[i%len(layout)]}" data-topic="{p['topic']}" href="{p['url']}">
    <small>{len(posts)-i:02} / {p['topic']}</small>
    <div class="cover{p.get('style','')}"><img loading="{'eager' if not i else 'lazy'}" alt="" src="{media(p['cover'])}"></div>
    <div class="details"><small>{p['day']} · {p['minutes']} min read</small><h2>{p['title']}</h2><p>{p['summary']}</p></div>
    <span class="arrow" aria-hidden="true">↗</span></a>'''
topics=''.join(f'<button aria-pressed="false">{x}</button>' for x in dict.fromkeys(p['topic'] for p in posts))
home=f'''<section class="mast">
<div><small>Ravzzy / Independent writing</small><h1>The Journal<span>.</span></h1>
<p>My thoughts on the apps I build, the stories I read and what I learn along the way.</p>
<a class="read" href="#stories">Browse all stories ↓</a></div>
<div class="studio">{host}<div class="caption"><button class="act" hidden>Play</button> Drag to turn ↔</div></div>
</section>
<section id="stories"><div class="tools" hidden><div class="filters"><button aria-pressed="true">All</button>{topics}</div>
<input type="search" aria-label="Search stories" placeholder="Search stories…"></div>
<div class="folio"><small id="count" aria-live="polite">{len(posts)} stories</small><a href="/blog/feed.xml">RSS ↗</a></div>
<div class="spread" aria-label="Stories" role="region">
{''.join(card(p,i) for i,p in enumerate(posts))}</div>
<p id="empty" hidden>No matching stories. Try another topic or keyword.</p></section>'''
Path('blogs.html').write_text(page('/blogs.html','The Journal','Independent writing on apps, design, reading and engineering by Ravzzy.',posts[0]['cover'],home))
feed=['<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/" xmlns:atom="http://www.w3.org/2005/Atom"><channel><atom:link href="'+root+'/blog/feed.xml" rel="self" type="application/rss+xml"/><title>Ravzzy Journal</title><link>'+root+'/blogs.html</link><description>Notes from Ravzzy’s digital garage.</description>']
for i,p in enumerate(posts):
    slug=p['url'].split('/')[2]
    replies=''.join(f"<blockquote><strong>{esc(c['name'])}</strong><p>{esc(c['message'])}</p></blockquote>"
                    for c in comments.get(slug,[]))
    following=posts[(i+1)%len(posts)]
    body=f'''<div class="progress"></div><article>
    <div class="back"><a href="/blogs.html#stories">← All stories</a><small>{p['topic']} / {len(posts)-i:02}</small></div>
    <h1>{p['title']}</h1>
    <div class="byline">By Ravzzy · <time datetime="{p['date']}">{p['day']}</time> · {p['minutes']} min read</div>
    <div class="story">{p['body']}</div>
    <section class="discussion"><h2>Afterthoughts<span>.</span></h2>
{replies}
    <form hidden data-slug="{slug}">
    <label>Display name<input required maxlength="48" autocomplete="nickname"></label>
    <label>Your comment<textarea required maxlength="800" rows="4"></textarea></label>
    <p>Continue to GitHub to review and submit. You’ll need an account. Your issue will be public immediately. I’ll review it before adding your name and comment here.</p>
    <button class="read" type="submit">Continue to GitHub ↗</button></form></section>
    <a class="next-story" href="{following['url']}"><small>Next story ↗</small><h2>{following['title']}</h2></a></article>'''
    dest=Path(p['url'].strip('/'))
    dest.mkdir(exist_ok=True,parents=True)
    (dest/'index.html').write_text(page(p['url'],p['title'],p['summary'],p['cover'],body,p))
    full=p['body'].replace('src="/','src="'+root+'/').replace('href="/','href="'+root+'/')
    cover=media(p['cover'])
    mime='image/jpeg' if cover.endswith('.jpg') else 'image/webp'
    size=Path(cover[1:]).stat().st_size
    assert ']]>' not in full
    feed.append(f"""<item><title>{p['title']}</title><link>{root}{p['url']}</link><guid>{root}{p['url']}</guid><pubDate>{format_datetime(p['stamp'])}</pubDate><category>{p['topic']}</category>
<enclosure url="{root}{cover}" length="{size}" type="{mime}"/>
<media:content url="{root}{cover}" medium="image" type="{mime}"/>
<media:thumbnail url="{root}{cover}"/>
<description>{esc(full)}</description><content:encoded><![CDATA[{full}]]></content:encoded></item>""")
Path('blog/feed.xml').write_text('\n'.join(feed)+'</channel></rss>')
sitemap=Path('sitemap.xml')
s=re.sub(r'    <!-- Journal: start -->.*?<!-- Journal: end -->\n','',sitemap.read_text(),flags=re.S)
urls=''.join(f"    <url><loc>{root}{p['url']}</loc></url>\n" for p in posts)
sitemap.write_text(s.replace('</urlset>','    <!-- Journal: start -->\n'+urls+'    <!-- Journal: end -->\n</urlset>'))
