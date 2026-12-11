const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Set SERPAPI_API_KEY in .env to enable SerpAPI-backed Google Lens
function getApiKey() {
    return process.env.SERPAPI_API_KEY || '';
}

/**
 * Cleans HTML tags and decodes named, hex, and decimal HTML entities.
 * 
 * @param {string} text The text to clean
 * @returns {string}
 */
function cleanText(text) {
    if (!text) return '';
    
    // Remove HTML tags
    let clean = text.replace(/<[^>]+>/g, '');
    
    // Decode named entities
    const namedEntities = {
        '&amp;': '&',
        '&lt;': '<',
        '&gt;': '>',
        '&quot;': '"',
        '&apos;': "'",
        '&nbsp;': ' ',
        '&middot;': '·',
        '&bull;': '•',
        '&ndash;': '–',
        '&mdash;': '—',
        '&rsquo;': '’',
        '&lsquo;': '‘',
        '&rdquo;': '”',
        '&ldquo;': '“'
    };
    
    for (const [entity, char] of Object.entries(namedEntities)) {
        clean = clean.replaceAll(entity, char);
    }
    
    // Decode hex HTML entities (e.g. &#x3ce;)
    clean = clean.replace(/&#[xX]([0-9a-fA-F]+);/g, (match, hex) => {
        try {
            return String.fromCodePoint(parseInt(hex, 16));
        } catch (e) {
            return match;
        }
    });
    
    // Decode decimal HTML entities (e.g. &#969;)
    clean = clean.replace(/&#([0-9]+);/g, (match, dec) => {
        try {
            return String.fromCodePoint(parseInt(dec, 10));
        } catch (e) {
            return match;
        }
    });
    
    // Remove short/long Google citation codes, e.g. 0;4fc;: or 0;9f5;: or 0;ω; or 0;969;
    clean = clean.replace(/\d+(?:;[^;\s]+)+;:?/g, '');
    
    // Collapse multiple spaces to single space
    clean = clean.replace(/[ \t]+/g, ' ');
    
    return clean.trim();
}

/**
 * Loads Gemini cookie and Groq API keys from keys.json.
 * 
 * @returns {{GEMINI_COOKIE: string, GROQ_API_KEYS: string[]}}
 */
function getAiKeys() {
    try {
        const keysPath = path.join(__dirname, '../keys.json');
        if (fs.existsSync(keysPath)) {
            const keys = JSON.parse(fs.readFileSync(keysPath, 'utf8'));
            return {
                GEMINI_COOKIE: keys.GEMINI_COOKIE || '',
                GROQ_API_KEYS: keys.GROQ_API_KEYS || []
            };
        }
    } catch (e) {
        console.error('[LensScraper] Failed to load AI keys:', e.message);
    }
    return { GEMINI_COOKIE: '', GROQ_API_KEYS: [] };
}

/**
 * Extracts and formats the text response from an API.
 * 
 * @param {any} data The response data from the API
 * @returns {string} The text response
 */
function extractResponse(data) {
    if (typeof data === 'string') return data;
    let res = data?.data?.response || data?.data || data?.result || data?.message || data?.answer || data?.response;
    if (typeof res === 'object') {
        return res?.text || res?.content || JSON.stringify(res);
    }
    return String(res || data);
}

/**
 * Robust helper to extract and validate JSON content from LLM response.
 * 
 * @param {string} text The raw LLM response text
 * @returns {object|null} The parsed overview object or null
 */
function extractJsonFromText(text) {
    if (!text) return null;
    let cleanText = text.trim();
    if (cleanText.startsWith('```')) {
        cleanText = cleanText.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
    }
    try {
        const obj = JSON.parse(cleanText);
        if (obj && (obj.intro || (obj.bullets && Array.isArray(obj.bullets)))) {
            return {
                intro: obj.intro || '',
                bullets: Array.isArray(obj.bullets) ? obj.bullets : [],
                sources: []
            };
        }
    } catch (e) {
        try {
            console.error('[LensScraper] JSON parsing failed, attempting regex extraction:', e.message);
            const introMatch = cleanText.match(/"intro"\s*:\s*"([^"]+)"/);
            const intro = introMatch ? introMatch[1] : '';
            
            const bulletsMatch = cleanText.match(/"bullets"\s*:\s*\[([\s\S]*?)\]/);
            const bullets = [];
            if (bulletsMatch) {
                const bulletItems = bulletsMatch[1].split(',');
                bulletItems.forEach(item => {
                    const cleanItem = item.trim().replace(/^"|"$/g, '').trim();
                    if (cleanItem) bullets.push(cleanItem);
                });
            }
            if (intro || bullets.length > 0) {
                return { intro, bullets, sources: [] };
            }
        } catch (regexErr) {
            console.error('[LensScraper] Regex JSON extraction failed:', regexErr.message);
        }
    }
    return null;
}

/**
 * Fallback parser for plain text response from LLM if JSON formatting fails.
 * 
 * @param {string} text The raw text response
 * @returns {object|null}
 */
function parseLlmTextFallback(text) {
    if (!text) return null;
    const lines = text.split('\n')
        .map(l => l.trim())
        .filter(l => l.length > 0);
    
    if (lines.length === 0) return null;
    
    let intro = '';
    const bullets = [];
    const bulletRegex = /^[-*•\d+\.]\s*/;
    if (!bulletRegex.test(lines[0])) {
        intro = lines[0];
        lines.slice(1).forEach(line => {
            const cleanLine = line.replace(bulletRegex, '').trim();
            if (cleanLine) bullets.push(cleanLine);
        });
    } else {
        lines.forEach(line => {
            const cleanLine = line.replace(bulletRegex, '').trim();
            if (cleanLine) bullets.push(cleanLine);
        });
        intro = 'Berikut adalah rincian informasi yang ditemukan:';
    }
    
    return {
        intro: intro,
        bullets: bullets.slice(0, 5),
        sources: []
    };
}

/**
 * Generates an ultimate local fallback AI Overview if all LLM models fail or timeout.
 * 
 * @param {string} queryText Optional query text
 * @param {array} matches Visual matches
 * @param {object} knowledgeGraph Knowledge Graph object
 * @returns {object}
 */
function generateLocalFallbackOverview(queryText, matches, knowledgeGraph) {
    console.log('[LensScraper] Generating ultimate local fallback AI Overview...');
    
    let intro = '';
    const bullets = [];
    
    if (knowledgeGraph && knowledgeGraph.title) {
        intro = `Berdasarkan pencarian visual, gambar ini teridentifikasi sebagai ${knowledgeGraph.title}.`;
        if (knowledgeGraph.description) {
            bullets.push(cleanText(knowledgeGraph.description));
        }
    } else if (queryText) {
        intro = `Hasil pencarian visual untuk kueri "${queryText}".`;
    } else if (matches && matches.length > 0 && matches[0].title) {
        intro = `Berdasarkan pencarian visual, gambar ini teridentifikasi sebagai ${matches[0].title}.`;
    } else {
        intro = 'Hasil pencarian gambar Google Lens.';
    }
    
    if (matches && matches.length > 0) {
        const uniqueMatches = [];
        const titlesSeen = new Set();
        
        for (const match of matches) {
            if (match.title && !titlesSeen.has(match.title.toLowerCase())) {
                titlesSeen.add(match.title.toLowerCase());
                uniqueMatches.push(match);
                if (uniqueMatches.length >= 3) break;
            }
        }
        
        uniqueMatches.forEach(match => {
            const sourceText = match.source ? ` (Sumber: ${match.source})` : '';
            bullets.push(`Menampilkan kemiripan visual dengan ${match.title}${sourceText}.`);
        });
    }
    
    if (bullets.length === 0) {
        bullets.push('Temukan hasil pencarian visual selengkapnya pada daftar di bawah.');
    }
    
    return {
        intro,
        bullets,
        sources: []
    };
}

/**
 * Synthesizes an AI Overview by querying Gemini or Groq API.
 * 
 * @param {string} queryText Optional query text
 * @param {array} matches Visual matches
 * @param {object} knowledgeGraph Knowledge Graph object
 * @returns {Promise<object>}
 */
async function synthesizeAiOverview(queryText, matches, knowledgeGraph) {
    const keys = getAiKeys();
    
    let promptContext = '';
    if (queryText) {
        promptContext += `Kueri pencarian pengguna: ${queryText}\n`;
    }
    if (knowledgeGraph) {
        promptContext += `Graf Pengetahuan:\n`;
        if (knowledgeGraph.title) promptContext += `- Judul: ${knowledgeGraph.title}\n`;
        if (knowledgeGraph.subtitle) promptContext += `- Subjudul: ${knowledgeGraph.subtitle}\n`;
        if (knowledgeGraph.description) promptContext += `- Deskripsi: ${knowledgeGraph.description}\n`;
    }
    if (matches && matches.length > 0) {
        promptContext += `Hasil Pencarian Visual Teratas:\n`;
        matches.slice(0, 8).forEach((match, i) => {
            promptContext += `- Hasil ${i + 1}: ${match.title} (Sumber: ${match.source || 'tidak diketahui'})\n`;
        });
    }

    const systemPrompt = `Kamu adalah asisten AI ahli dalam menganalisis hasil pencarian gambar Google Lens. Tugasmu adalah membuat Ringkasan AI (AI Overview) dalam Bahasa Indonesia berdasarkan data hasil pencarian visual dan graf pengetahuan yang diberikan.
     
Format output WAJIB berupa JSON dengan struktur berikut:
{
  "intro": "paragraf pengantar singkat (1-3 kalimat) yang mengidentifikasi objek/gambar dan memberikan penjelasan umum",
  "bullets": [
    "poin penting pertama tentang detail, asal-usul, atau fitur objek",
    "poin penting kedua tentang kegunaan, spesifikasi, atau fakta menarik",
    "poin penting ketiga tentang informasi relevan lainnya"
  ]
}

Aturan penting:
1. Tulis respons dalam Bahasa Indonesia yang formal, informatif, dan ringkas.
2. Jangan sertakan angka sitasi, tautan, atau tanda kurung sitasi seperti [1], [2], atau kode seperti '0;4fc;:'.
3. Kembalikan HANYA string JSON valid tersebut. Jangan tambahkan penjelasan lain di luar JSON. Jangan gunakan markdown block \`\`\`json.`;

    const userPrompt = `Berikut adalah data hasil pencarian gambar:\n\n${promptContext}\n\nSilakan buat Ringkasan AI (AI Overview) dalam format JSON sesuai instruksi.`;

    if (keys.GEMINI_COOKIE) {
        try {
            console.log('[LensScraper] Synthesizing AI Overview using Gemini API...');
            const response = await axios.post('https://api.siputzx.my.id/api/ai/gemini', {
                text: userPrompt,
                content: userPrompt,
                cookie: keys.GEMINI_COOKIE,
                promptSystem: systemPrompt
            }, {
                timeout: 15000
            });
            
            const rawText = extractResponse(response.data);
            console.log('[LensScraper] Gemini synthesis response received.');
            
            const parsed = extractJsonFromText(rawText) || parseLlmTextFallback(rawText);
            if (parsed) {
                return parsed;
            }
        } catch (geminiErr) {
            console.error('[LensScraper] Gemini synthesis failed:', geminiErr.message);
        }
    }

    if (keys.GROQ_API_KEYS && keys.GROQ_API_KEYS.length > 0) {
        const groqKey = keys.GROQ_API_KEYS[Math.floor(Math.random() * keys.GROQ_API_KEYS.length)];
        const groqModel = 'llama-3.3-70b-specdec';
        try {
            console.log(`[LensScraper] Synthesizing AI Overview using Groq API (${groqModel})...`);
            const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                model: groqModel,
                max_tokens: 1024,
                temperature: 0.5,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ]
            }, {
                headers: { 
                    'Authorization': `Bearer ${groqKey}`, 
                    'Content-Type': 'application/json' 
                },
                timeout: 15000
            });

            const rawText = response.data?.choices?.[0]?.message?.content || '';
            console.log('[LensScraper] Groq synthesis response received.');
            
            const parsed = extractJsonFromText(rawText) || parseLlmTextFallback(rawText);
            if (parsed) {
                return parsed;
            }
        } catch (groqErr) {
            console.error('[LensScraper] Groq synthesis failed:', groqErr.message);
        }
    }

    return generateLocalFallbackOverview(queryText, matches, knowledgeGraph);
}

/**
 * Parses text_blocks and references from ai_overview data into a structured object.
 * Works with both the initial response and detailed response formats.
 * 
 * @param {object} aiData - Object containing text_blocks and/or references
 * @returns {{intro: string, bullets: string[], sources: {title: string, link: string}[]} | null}
 */
function parseAiOverviewData(aiData) {
    if (!aiData) return null;

    const parsedOverview = {
        intro: '',
        bullets: [],
        sources: []
    };

    // Extract text content from text_blocks
    if (aiData.text_blocks && Array.isArray(aiData.text_blocks)) {
        aiData.text_blocks.forEach(block => {
            if (block.snippet) {
                const cleanedSnippet = cleanText(block.snippet);
                if (cleanedSnippet) {
                    if (!parsedOverview.intro) {
                        parsedOverview.intro = cleanedSnippet;
                    } else {
                        parsedOverview.bullets.push(cleanedSnippet);
                    }
                }
            }
            if (block.list && Array.isArray(block.list)) {
                block.list.forEach(item => {
                    if (item.snippet) {
                        const cleanedSnippet = cleanText(item.snippet);
                        if (cleanedSnippet) {
                            parsedOverview.bullets.push(cleanedSnippet);
                        }
                    }
                });
            }
        });
    }

    // Extract reference sources
    if (aiData.references && Array.isArray(aiData.references)) {
        aiData.references.forEach(ref => {
            if (ref.link) {
                parsedOverview.sources.push({
                    title: cleanText(ref.title || ref.source || 'Sumber'),
                    link: ref.link
                });
            }
        });
    }

    if (parsedOverview.intro || parsedOverview.bullets.length > 0) {
        return parsedOverview;
    }
    return null;
}

/**
 * Scrapes visual match results and AI Overview from Google Lens using SerpAPI.
 * 
 * @param {string} imageUrl The publicly accessible URL of the image.
 * @param {string} queryText Optional query text to narrow down the search.
 * @returns {Promise<{matches: Array<{title: string, link: string, source: string, thumbnail: string}>, aiOverview: {intro: string, bullets: Array<string>, sources: Array<{title: string, link: string}>} | null}>}
 */
async function scrapeGoogleLens(imageUrl, queryText = '') {
    const apiKey = getApiKey();
    console.log(`[LensScraper] Calling SerpAPI Google Lens for URL: ${imageUrl}, Query: "${queryText}"`);

    try {
        // 1. Initial request to Google Lens engine on SerpAPI
        const lensParams = {
            engine: 'google_lens',
            url: imageUrl,
            api_key: apiKey,
            hl: 'id'
        };
        if (queryText && queryText.trim()) {
            lensParams.q = queryText.trim();
        }

        const response = await axios.get('https://serpapi.com/search.json', {
            params: lensParams,
            timeout: 30000 // 30s timeout
        });

        const data = response.data;
        const result = {
            matches: [],
            aiOverview: null
        };

        // 2. Parse visual matches (keep ALL data from API response)
        if (data.visual_matches && Array.isArray(data.visual_matches)) {
            result.matches = data.visual_matches.map(match => ({
                position: match.position,
                title: cleanText(match.title || 'Gambar Serupa'),
                link: match.link || '',
                source: cleanText(match.source || ''),
                thumbnail: match.thumbnail || '',
                image: match.image || ''
            })).filter(m => m.link !== '');
        }

        // 3. Parse AI Overview (Ringkasan AI) if available
        if (data.ai_overview) {
            const aiOverviewRaw = data.ai_overview;
            console.log('[LensScraper] AI Overview found. Keys:', Object.keys(aiOverviewRaw).join(', '));

            // Case A: ai_overview already has text_blocks inline (try parsing directly first)
            const directParsed = parseAiOverviewData(aiOverviewRaw);
            if (directParsed) {
                result.aiOverview = directParsed;
                console.log('[LensScraper] AI Overview parsed directly from initial response.');
            }

            // Case B: ai_overview has page_token for detailed follow-up
            if (!result.aiOverview && aiOverviewRaw.page_token) {
                try {
                    console.log('[LensScraper] Fetching detailed AI Overview with page_token...');
                    const detailedResponse = await axios.get('https://serpapi.com/search.json', {
                        params: {
                            engine: 'google_ai_overview',
                            page_token: aiOverviewRaw.page_token,
                            api_key: apiKey,
                            hl: 'id',
                            no_cache: 'true'
                        },
                        timeout: 30000
                    });

                    const detailedData = detailedResponse.data;
                    console.log('[LensScraper] Detail response keys:', Object.keys(detailedData).join(', '));

                    // Try nested ai_overview first, then top-level
                    const aiSrc = detailedData.ai_overview || detailedData;
                    const detailedParsed = parseAiOverviewData(aiSrc);

                    if (detailedParsed) {
                        result.aiOverview = detailedParsed;
                        console.log('[LensScraper] Detailed AI Overview parsed successfully.');
                    } else {
                        console.log('[LensScraper] Detailed AI Overview had no usable text_blocks.',
                            'ai_overview_state:', detailedData.search_information?.ai_overview_state || 'unknown');
                    }
                } catch (detailedErr) {
                    console.error('[LensScraper] Failed to fetch detailed AI Overview:', detailedErr.message);
                }
            }
        }

        // 4. Also check knowledge_graph for additional context
        if (data.knowledge_graph) {
            result.knowledgeGraph = {
                title: data.knowledge_graph.title || '',
                subtitle: data.knowledge_graph.subtitle || '',
                description: data.knowledge_graph.description || '',
                link: data.knowledge_graph.link || ''
            };
        }

        // 5. Fallback to standard Google Search if AI Overview is still missing/empty
        if (!result.aiOverview) {
            let fallbackQuery = '';
            if (queryText && queryText.trim()) {
                fallbackQuery = queryText.trim();
            } else if (result.knowledgeGraph && result.knowledgeGraph.title) {
                fallbackQuery = result.knowledgeGraph.title;
            } else if (result.matches && result.matches.length > 0 && result.matches[0].title) {
                fallbackQuery = result.matches[0].title;
            }

            if (fallbackQuery) {
                console.log(`[LensScraper] AI Overview not found in Lens response. Falling back to Google Search for: "${fallbackQuery}"`);
                try {
                    const fallbackResponse = await axios.get('https://serpapi.com/search.json', {
                        params: {
                            engine: 'google',
                            q: fallbackQuery,
                            api_key: apiKey,
                            hl: 'id',
                            no_cache: 'true'
                        },
                        timeout: 30000
                    });

                    const fallbackData = fallbackResponse.data;
                    if (fallbackData.ai_overview) {
                        const fbAiOverviewRaw = fallbackData.ai_overview;
                        console.log('[LensScraper] Fallback AI Overview found. Keys:', Object.keys(fbAiOverviewRaw).join(', '));

                        const fbDirectParsed = parseAiOverviewData(fbAiOverviewRaw);
                        if (fbDirectParsed) {
                            result.aiOverview = fbDirectParsed;
                            console.log('[LensScraper] Fallback AI Overview parsed directly.');
                        }

                        if (!result.aiOverview && fbAiOverviewRaw.page_token) {
                            try {
                                console.log('[LensScraper] Fetching detailed fallback AI Overview with page_token...');
                                const detailedFbResponse = await axios.get('https://serpapi.com/search.json', {
                                    params: {
                                        engine: 'google_ai_overview',
                                        page_token: fbAiOverviewRaw.page_token,
                                        api_key: apiKey,
                                        hl: 'id',
                                        no_cache: 'true'
                                    },
                                    timeout: 30000
                                });

                                const detailedFbData = detailedFbResponse.data;
                                const fbAiSrc = detailedFbData.ai_overview || detailedFbData;
                                const detailedFbParsed = parseAiOverviewData(fbAiSrc);
                                if (detailedFbParsed) {
                                    result.aiOverview = detailedFbParsed;
                                    console.log('[LensScraper] Detailed fallback AI Overview parsed successfully.');
                                }
                            } catch (fbDetailedErr) {
                                console.error('[LensScraper] Failed to fetch detailed fallback AI Overview:', fbDetailedErr.message);
                            }
                        }
                    } else {
                        console.log('[LensScraper] Google Search fallback did not return an AI Overview.');
                    }
                } catch (fallbackErr) {
                    console.error('[LensScraper] Fallback Google Search failed:', fallbackErr.message);
                }
            }
        }

        // 6. If AI Overview is STILL missing/empty, call synthesizeAiOverview
        const hasValidAiOverview = result.aiOverview && 
            (result.aiOverview.intro || (result.aiOverview.bullets && result.aiOverview.bullets.length > 0));
        
        if (!hasValidAiOverview) {
            console.log('[LensScraper] AI Overview missing or empty. Initiating LLM synthesis...');
            try {
                result.aiOverview = await synthesizeAiOverview(queryText, result.matches, result.knowledgeGraph);
            } catch (synthErr) {
                console.error('[LensScraper] AI Overview synthesis failed completely, using local fallback:', synthErr.message);
                result.aiOverview = generateLocalFallbackOverview(queryText, result.matches, result.knowledgeGraph);
            }
        }

        console.log(`[LensScraper] Successfully processed. Matches: ${result.matches.length}, AI Overview: ${!!result.aiOverview}`);
        return result;

    } catch (error) {
        console.error('[LensScraper] SerpAPI call failed:', error.response ? error.response.data : error.message);
        throw new Error(`SerpAPI error: ${error.message}`);
    }
}

module.exports = { scrapeGoogleLens, synthesizeAiOverview, generateLocalFallbackOverview };
