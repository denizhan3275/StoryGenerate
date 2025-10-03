import React, { useState, useEffect } from 'react'
import HTMLFlipBook from "react-pageflip"
import './FlipBook.css'

function FlipBook({ story, onClose }) {
  const [storyPages, setStoryPages] = useState([])

  useEffect(() => {
    if (story && story.content) {
      const sections = splitStoryIntoSections(story.content)
      setStoryPages(sections)
    }
  }, [story])

  const splitStoryIntoSections = (content) => {
    // Split story into 3 main sections to match n8n's 3 generated images
    // Beginning, Middle, End - each will have its corresponding image
    const paragraphs = content.split('\n').filter(p => p.trim().length > 0)
    const totalParagraphs = paragraphs.length
    
    if (totalParagraphs <= 3) {
      // If we have 3 or fewer paragraphs, each becomes a section
      return paragraphs
    }
    
    // Calculate section sizes (roughly equal)
    const sectionSize = Math.ceil(totalParagraphs / 3)
    const sections = []
    
    // Section 1: Beginning (order_index 0)
    const beginningParagraphs = paragraphs.slice(0, sectionSize)
    sections.push(beginningParagraphs.join('\n\n'))
    
    // Section 2: Middle (order_index 1)
    const middleParagraphs = paragraphs.slice(sectionSize, sectionSize * 2)
    sections.push(middleParagraphs.join('\n\n'))
    
    // Section 3: End (order_index 2)
    const endParagraphs = paragraphs.slice(sectionSize * 2)
    sections.push(endParagraphs.join('\n\n'))
    
    return sections.filter(section => section.trim().length > 0)
  }

  if (!story) {
    return null
  }

  return (
    <div className="flipbook-overlay">
      <div className="flipbook-container">
        <button className="close-book-button" onClick={onClose}>
          ✕ Close Book
        </button>
        
        <HTMLFlipBook 
          width={370} 
          height={500}
          maxShadowOpacity={0.5}
          drawShadow={true}
          showCover={true}
          size='fixed'
          className="story-flipbook"
        >
          {/* Cover Page */}
          <div className="page cover-page">
            <div className="page-content cover">
              <div className="story-cover">
                <h1 className="story-title">{story.title}</h1>
                <div className="story-meta-cover">
                  <p className="story-author">Created with HalamStory</p>
                  <p className="story-date">
                    {new Date(story.created_at).toLocaleDateString('tr-TR')}
                  </p>
                  {story.characters && story.characters.length > 0 && (
                    <div className="story-characters">
                      <p className="characters-label">Characters:</p>
                      <p className="characters-list">{story.characters.join(', ')}</p>
                    </div>
                  )}
                  {story.words_to_learn && story.words_to_learn.length > 0 && (
                    <div className="story-words">
                      <p className="words-label">Words to Learn:</p>
                      <p className="words-list">{story.words_to_learn.join(', ')}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Story Pages - 3 Sections with Images */}
          {storyPages.map((sectionContent, sectionIndex) => {
            // Get image for this section (order_index matches: 0=Beginning, 1=Middle, 2=End)
            const sectionImage = story.story_images && story.story_images.find(img => img.order_index === sectionIndex)
            const sectionNames = ['Beginning', 'Middle', 'End']
            
            return (
              <div className="page story-page" key={sectionIndex}>
                <div className="page-content">
                  <div className="page-header">
                    <h3 className="chapter-title">{sectionNames[sectionIndex]}</h3>
                    <span className="page-number">Section {sectionIndex + 1}</span>
                  </div>
                  
                  <div className="content-container">
                    {/* Section Image from n8n */}
                    {sectionImage && (
                      <div className="page-image">
                        <img 
                          src={sectionImage.image_url} 
                          alt={sectionImage.alt_text || `${sectionNames[sectionIndex]} of the story`}
                          onError={(e) => {
                            e.target.style.display = 'none'
                          }}
                        />
                      </div>
                    )}
                    
                    {/* Story Text */}
                    <div className="story-text">
                      {sectionContent.split('\n\n').map((paragraph, pIndex) => (
                        <p key={pIndex} className="story-paragraph">
                          {paragraph}
                        </p>
                      ))}
                    </div>
                  </div>
                  
                  <div className="page-footer">
                    <div className="page-decoration">✦ ✦ ✦</div>
                  </div>
                </div>
              </div>
            )
          })}

          {/* Back Cover */}
          <div className="page back-cover-page">
            <div className="page-content back-cover">
              <div className="back-cover-content">

                <h2> 📖</h2>
                
              </div>
            </div>
          </div>
        </HTMLFlipBook>
      </div>
    </div>
  )
}

export default FlipBook