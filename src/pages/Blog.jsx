import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { DECOR_DB } from '../db'

const postCache = new Map()

export default function Blog() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const [htmlContent, setHtmlContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth <= 992 : false)

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 992)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const cleanSlug = slug.replace(/^blog-/, '')

  
  // Fetch details of other posts for the sidebar (excluding the current one)
  const sidebarPosts = DECOR_DB.filter(item => {
    if (!item.link) return false
    const itemSlug = item.link.replace('.html', '').replace(/^blog-/, '')
    return itemSlug !== cleanSlug
  }).slice(0, 4)

  useEffect(() => {
    if (postCache.has(cleanSlug)) {
      const cached = postCache.get(cleanSlug)
      document.title = cached.title
      setHtmlContent(cached.content)
      setLoading(false)
      setError(false)
      window.scrollTo(0, 0)
      return
    }

    setLoading(true)
    setError(false)
    
    const fetchUrl = `/blog/${cleanSlug}.html`
    
    fetch(fetchUrl)
      .then(res => {
        if (!res.ok) {
          return fetch(`/blogs/blog-${cleanSlug}.html`).then(r2 => {
            if (!r2.ok) return fetch(`/blogs/blog-${cleanSlug}`).then(r3 => r3.text());
            if (!r2.ok) throw new Error('Blog post not found')
            return r2.text()
          })
        }
        return res.text()
      })
      .then(text => {
        // Fix garbled encoding characters (mojibake) globally in the fetched HTML string before parsing
        let cleanedText = text
          .replaceAll('ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¢', '&bull;')
          .replaceAll('Ã¢â‚¬Â¢', '&bull;')
          .replaceAll('Ã¢â,¬Â¢', '&bull;')
          .replaceAll('â€¢', '&bull;')
          .replaceAll('â‚¬Â¢', '&bull;')
          .replaceAll('Ã¢â‚¬Â¢', '&bull;')
          .replaceAll('ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“', '&mdash;')
          .replaceAll('Ã¢â‚¬â€', '&mdash;')
          .replaceAll('Ã¢â,¬â€œ', '&mdash;')
          .replaceAll('â€”', '&mdash;')
          .replaceAll('ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢', "'")
          .replaceAll('Ã¢â,¬â„¢', "'")
          .replaceAll('â€™', "'");

        // RegEx fallback to clean up any remaining weird symbols inside the author meta block
        cleanedText = cleanedText.replace(
          /(<div class="blog-author-meta">[\s\S]*?<span>Written by [^<]+<\/span>\s*)<span>[^<]+<\/span>(\s*<span>[A-Za-z]+ \d{1,2}, \d{4}<\/span>\s*)<span>[^<]+<\/span>(\s*<span>\d+ min read<\/span>)/g,
          '$1<span>&bull;</span>$2<span>&bull;</span>$3'
        );

        const parser = new DOMParser()
        const doc = parser.parseFromString(cleanedText, 'text/html')
        doc.querySelectorAll('.in-article-ad-card').forEach(el => el.remove())
        
        // Dynamically update document head tags for SEO
        const parsedTitle = doc.querySelector('title')?.textContent || doc.title
        if (parsedTitle) {
          document.title = parsedTitle
        }
        
        const parsedDesc = doc.querySelector('meta[name="description"]')?.getAttribute('content')
        let metaDescEl = document.querySelector('meta[name="description"]')
        if (parsedDesc) {
          if (!metaDescEl) {
            metaDescEl = document.createElement('meta')
            metaDescEl.setAttribute('name', 'description')
            document.head.appendChild(metaDescEl)
          }
          metaDescEl.setAttribute('content', parsedDesc)
        }
        
        let canonicalEl = document.querySelector('link[rel="canonical"]')
        if (!canonicalEl) {
          canonicalEl = document.createElement('link')
          canonicalEl.setAttribute('rel', 'canonical')
          document.head.appendChild(canonicalEl)
        }
        canonicalEl.setAttribute('href', `https://www.silverpetals.online/blog/${cleanSlug}`)
        // Force site name and correct avatar icon letter
        let authorMeta = doc.querySelector('.blog-author-meta')
        if (authorMeta) {
          let avatarEl = authorMeta.querySelector('.author-avatar')
          if (!avatarEl) {
            avatarEl = doc.createElement('div')
            avatarEl.className = 'author-avatar'
            authorMeta.prepend(avatarEl)
          }
          avatarEl.textContent = 'S'

          const authorMetaSpans = authorMeta.querySelectorAll('span')
          authorMetaSpans.forEach(span => {
            const text = span.textContent ? span.textContent.trim() : ''
            if (text.toLowerCase().includes('written by') || text.toLowerCase().startsWith('by ') || text.toLowerCase().includes('editorial team') || text.toLowerCase().includes('home style magic')) {
              span.textContent = 'Written by SilverPetals'
            } else if (text.toLowerCase().includes('min read')) {
              // Keep read time
            } else if (/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/i.test(text) || /\b\d{4}\b/.test(text)) {
              // Keep date
            } else {
              // Force clean bullet point delimiter!
              span.innerHTML = '&bull;'
            }
          })
        } else {
          // If no .blog-author-meta found, create and insert it
          const headerEl = doc.querySelector('.blog-post-header') || doc.querySelector('.blog-header') || doc.querySelector('.blog-wrapper')
          if (headerEl) {
            authorMeta = doc.createElement('div')
            authorMeta.className = 'blog-author-meta'
            authorMeta.innerHTML = `
              <div class="author-avatar">H</div>
              <span>Written by SilverPetals</span>
              <span>&bull;</span>
              <span>October 2026</span>
              <span>&bull;</span>
              <span>10 min read</span>
            `
            const titleEl = headerEl.querySelector('h1, h2, .blog-h2-title, .blog-post-title')
            if (titleEl && titleEl.nextSibling) {
              headerEl.insertBefore(authorMeta, titleEl.nextSibling)
            } else {
              headerEl.appendChild(authorMeta)
            }
          }
        }

        // Strip any affiliate disclosures or FTC disclosure paragraphs globally
        doc.querySelectorAll('.affiliate-disclosure, .ftc-disclosure').forEach(el => el.remove())
        doc.querySelectorAll('p').forEach(p => {
          if (p.textContent && (p.textContent.includes('As an Amazon Associate') || p.textContent.includes('FTC Affiliate Disclosure'))) {
            p.remove()
          }
        })

        let mainEl = doc.querySelector('.blog-main-content-column') ||
                     doc.querySelector('main.blog-main-content') || 
                     doc.querySelector('.blog-detail-container') || 
                     doc.querySelector('main') || 
                     doc.querySelector('.blog-container') || 
                     doc.querySelector('.blog-main-content')

        // Safety check: ensure mainEl contains the article title
        const titleEl = doc.querySelector('.blog-h2-title, .blog-post-title, .blog-header h1, .blog-post-header h1, h1')
        if (mainEl && titleEl && !mainEl.contains(titleEl)) {
          const headerEl = doc.querySelector('.blog-header, .blog-post-header') || titleEl
          mainEl.insertBefore(headerEl.cloneNode(true), mainEl.firstChild)
        }

        // Safety check: ensure mainEl contains the hero image if present in the document
        const heroEl = doc.querySelector('.blog-hero-image-container')
        if (mainEl && heroEl && !mainEl.contains(heroEl)) {
          const titleInMain = mainEl.querySelector('.blog-h2-title, .blog-post-title, .blog-header, .blog-post-header, h1, .blog-author-meta')
          if (titleInMain && titleInMain.nextSibling) {
            mainEl.insertBefore(heroEl.cloneNode(true), titleInMain.nextSibling)
          } else {
            mainEl.insertBefore(heroEl.cloneNode(true), mainEl.firstChild)
          }
        }


        const pageTitle = doc.querySelector('title')?.textContent
        if (pageTitle) {
          document.title = pageTitle
        }

        const headStyles = Array.from(doc.querySelectorAll('head style'))
          .map(s => s.outerHTML)
          .join('\n')

        const finalHtml = headStyles + (mainEl ? mainEl.innerHTML : doc.body.innerHTML)
        postCache.set(cleanSlug, { title: document.title, content: finalHtml })
        setHtmlContent(finalHtml)
        setLoading(false)
        window.scrollTo(0, 0)
      })
      .catch(err => {
        console.error(err)
        setError(true)
        setLoading(false)
      })
  }, [cleanSlug])


  const handleContainerClick = (e) => {
    const anchor = e.target.closest('a')
    if (anchor) {
      const href = anchor.getAttribute('href')
      if (href) {
        if (href === 'index.html' || href === '/') {
          e.preventDefault()
          navigate('/')
        } 
        else if (href.endsWith('.html') && !href.startsWith('http') && !href.startsWith('//')) {
          e.preventDefault()
          const nextSlug = href.replace('.html', '').replace(/^blog-/, '')
          navigate(`/blog/${nextSlug}`)
        }
      }
    }
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh', fontFamily: 'var(--font-sans)' }}>
        <p style={{ fontSize: '1.2rem', color: 'var(--color-text-muted)' }}>Loading design guide...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: '60vh', fontFamily: 'var(--font-sans)', gap: '16px' }}>
        <h3>Design Guide Not Found</h3>
        <p style={{ color: 'var(--color-text-muted)' }}>The blog post you are looking for does not exist or has been moved.</p>
        <button className="btn btn-primary" onClick={() => navigate('/')}>Back to Home</button>
      </div>
    )
  }

  return (
    <div className="blog-page-container">
      <div className="blog-layout-wrapper">
        {/* Main Article Content Column */}
        <main
          className="blog-main-content-column"
          onClick={handleContainerClick}
          dangerouslySetInnerHTML={{ __html: htmlContent }}
        />

        {/* Sidebar Inspiration Column */}
        <aside className="blog-sidebar-column" aria-label="Sidebar Inspiration & Resources">
          <div className="sidebar-sticky-content">

            <div className="sidebar-widget">
              <h3 className="sidebar-section-title">Trending Guides</h3>
              
              <div className="sidebar-posts-list">
                {sidebarPosts.map((post) => {
                  const postSlug = post.link.replace('.html', '').replace(/^blog-/, '')
                  return (
                    <div 
                      key={post.id} 
                      className="sidebar-post-card"
                      onClick={() => {
                        navigate(`/blog/${postSlug}`);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <div className="sidebar-post-image">
                        <img src={post.image} alt={post.title} />
                      </div>
                      <div className="sidebar-post-info">
                        <span className="sidebar-post-category">{post.categoryLabel}</span>
                        <h4 className="sidebar-post-title">{post.title}</h4>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>


            {/* Popular Categories Cloud */}
            <div className="sidebar-widget">
              <h3 className="sidebar-section-title">Explore Categories</h3>
              <div className="sidebar-categories-cloud">
                <a href="/category/living-room" onClick={(e) => { e.preventDefault(); navigate('/category/living-room'); }} className="sidebar-cat-pill">Living Room</a>
                <a href="/category/kitchen" onClick={(e) => { e.preventDefault(); navigate('/category/kitchen'); }} className="sidebar-cat-pill">Kitchen</a>
                <a href="/category/bedroom" onClick={(e) => { e.preventDefault(); navigate('/category/bedroom'); }} className="sidebar-cat-pill">Bedroom</a>
                <a href="/category/bathroom" onClick={(e) => { e.preventDefault(); navigate('/category/bathroom'); }} className="sidebar-cat-pill">Bathroom</a>
                <a href="/category/outdoor" onClick={(e) => { e.preventDefault(); navigate('/category/outdoor'); }} className="sidebar-cat-pill">Outdoor & Patio</a>
                <a href="/category/home-decor" onClick={(e) => { e.preventDefault(); navigate('/category/home-decor'); }} className="sidebar-cat-pill">Home Decor</a>
                <a href="/category/ceiling" onClick={(e) => { e.preventDefault(); navigate('/category/ceiling'); }} className="sidebar-cat-pill">Ceiling</a>
                <a href="/category/flooring" onClick={(e) => { e.preventDefault(); navigate('/category/flooring'); }} className="sidebar-cat-pill">Flooring</a>
              </div>
            </div>

            {/* Newsletter Promo Widget */}
            <div className="sidebar-newsletter-promo">
              <h4>Join SilverPetals Club</h4>
              <p>Get handpicked interior design inspiration, smart buying guides & seasonal decor ideas directly to your inbox.</p>
              <form className="sidebar-newsletter-form" onSubmit={(e) => { e.preventDefault(); alert('Thank you for subscribing to SilverPetals!'); }}>
                <input type="email" placeholder="Enter your email" required className="sidebar-newsletter-input" />
                <button type="submit" className="sidebar-promo-btn">Join Club</button>
              </form>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
