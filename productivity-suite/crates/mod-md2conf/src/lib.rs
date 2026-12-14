//! Pure Rust module converting Markdown (with tables, code blocks, blockquotes, LaTeX math)
//! or browser-rendered HTML into Confluence-compatible Rich Text HTML.

use pulldown_cmark::{html, Options, Parser};
use regex::Regex;
use serde::Serialize;
use std::sync::OnceLock;

/// Output payload ready to be written to the OS clipboard by `core-clipboard`.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct RichPayload {
    pub html: String,
    pub plain: String,
    pub mode: &'static str,
}

const LATEX_SYMBOLS: &[(&str, &str)] = &[
    (r"\leq", "≤"),
    (r"\le", "≤"),
    (r"\geq", "≥"),
    (r"\ge", "≥"),
    (r"\neq", "≠"),
    (r"\ne", "≠"),
    (r"\approx", "≈"),
    (r"\rightarrow", "→"),
    (r"\to", "→"),
    (r"\leftarrow", "←"),
    (r"\Rightarrow", "⇒"),
    (r"\times", "×"),
    (r"\cdot", "·"),
    (r"\pm", "±"),
    (r"\infty", "∞"),
    (r"\alpha", "α"),
    (r"\beta", "β"),
    (r"\gamma", "γ"),
    (r"\delta", "δ"),
    (r"\Delta", "Δ"),
    (r"\theta", "θ"),
    (r"\lambda", "λ"),
    (r"\mu", "μ"),
    (r"\pi", "π"),
    (r"\sigma", "σ"),
    (r"\phi", "φ"),
    (r"\omega", "ω"),
];

fn extract_braced(s: &str, start_byte: usize) -> Option<(&str, usize)> {
    let bytes = s.as_bytes();
    if start_byte >= bytes.len() || bytes[start_byte] != b'{' {
        return None;
    }
    let mut depth = 0usize;
    for (offset, &b) in bytes[start_byte..].iter().enumerate() {
        if b == b'{' {
            depth += 1;
        } else if b == b'}' {
            depth -= 1;
            if depth == 0 {
                let end = start_byte + offset;
                return Some((&s[start_byte + 1..end], end + 1));
            }
        }
    }
    None
}

/// Convert a single LaTeX math expression into clean HTML/Unicode for Confluence.
pub fn latex_expr_to_html(expr: &str) -> String {
    let mut s = expr.trim().to_string();

    for cmd in [r"\text", r"\mathrm", r"\mathbf", r"\operatorname"] {
        let needle = format!("{cmd}{{");
        while let Some(idx) = s.find(&needle) {
            let brace_pos = idx + cmd.len();
            if let Some((inner, end)) = extract_braced(&s, brace_pos) {
                let replacement = inner.to_string();
                s.replace_range(idx..end, &replacement);
            } else {
                break;
            }
        }
    }

    while let Some(idx) = s.find(r"\frac{") {
        let num_start = idx + 5;
        let Some((num, after_num)) = extract_braced(&s, num_start) else {
            break;
        };
        let Some((den, after_den)) = extract_braced(&s, after_num) else {
            break;
        };
        let replacement = format!("{num} / {den}");
        s.replace_range(idx..after_den, &replacement);
    }

    for (cmd, sym) in LATEX_SYMBOLS {
        let pat = format!(r"{}([^A-Za-z]|$)", regex::escape(cmd));
        if let Ok(re) = Regex::new(&pat) {
            s = re
                .replace_all(&s, |caps: &regex::Captures| format!("{sym}{}", &caps[1]))
                .into_owned();
        }
    }

    static RE_SUB_BRACE: OnceLock<Regex> = OnceLock::new();
    static RE_SUP_BRACE: OnceLock<Regex> = OnceLock::new();
    static RE_SUB_CHAR: OnceLock<Regex> = OnceLock::new();
    static RE_SUP_CHAR: OnceLock<Regex> = OnceLock::new();

    let re_sub_b = RE_SUB_BRACE.get_or_init(|| Regex::new(r"_\{([^{}]+)\}").unwrap());
    let re_sup_b = RE_SUP_BRACE.get_or_init(|| Regex::new(r"\^\{([^{}]+)\}").unwrap());
    let re_sub_c = RE_SUB_CHAR.get_or_init(|| Regex::new(r"_([A-Za-z0-9])").unwrap());
    let re_sup_c = RE_SUP_CHAR.get_or_init(|| Regex::new(r"\^([A-Za-z0-9])").unwrap());

    s = re_sub_b.replace_all(&s, "<sub>$1</sub>").into_owned();
    s = re_sup_b.replace_all(&s, "<sup>$1</sup>").into_owned();
    s = re_sub_c.replace_all(&s, "<sub>$1</sub>").into_owned();
    s = re_sup_c.replace_all(&s, "<sup>$1</sup>").into_owned();
    s
}

/// Convert `$$...$$` and `$...$` math outside fenced code blocks and inline code to HTML/Unicode.
pub fn convert_latex_math(markdown_text: &str) -> String {
    static RE_CODE: OnceLock<Regex> = OnceLock::new();
    static RE_BLOCK_MATH: OnceLock<Regex> = OnceLock::new();
    static RE_INLINE_MATH: OnceLock<Regex> = OnceLock::new();

    let re_code = RE_CODE.get_or_init(|| Regex::new(r"(?s)```.*?```|`[^`\n]+`").unwrap());
    let re_block = RE_BLOCK_MATH.get_or_init(|| Regex::new(r"(?s)\$\$(.+?)\$\$").unwrap());
    let re_inline =
        RE_INLINE_MATH.get_or_init(|| Regex::new(r"\$([^\s$\n][^$\n]*?[^\s$\n]|[^\s$\n])\$").unwrap());

    let mut saved: Vec<String> = Vec::new();
    let masked = re_code
        .replace_all(markdown_text, |caps: &regex::Captures| {
            let idx = saved.len();
            saved.push(caps[0].to_string());
            format!("\x00CODE{idx}\x00")
        })
        .into_owned();

    let after_block = re_block
        .replace_all(&masked, |caps: &regex::Captures| {
            format!(
                r#"<p style="text-align: center;">{}</p>"#,
                latex_expr_to_html(&caps[1])
            )
        })
        .into_owned();

    let mut after_inline = re_inline
        .replace_all(&after_block, |caps: &regex::Captures| {
            latex_expr_to_html(&caps[1])
        })
        .into_owned();

    for (idx, orig) in saved.into_iter().enumerate() {
        after_inline = after_inline.replace(&format!("\x00CODE{idx}\x00"), &orig);
    }
    after_inline
}

fn wrap_html(inner: &str) -> String {
    format!(
        "<!DOCTYPE html>\n<html>\n<head>\n<meta charset=\"utf-8\">\n</head>\n<body>\n<div>\n{inner}\n</div>\n</body>\n</html>"
    )
}

/// Inject Confluence-compatible classes/inline styles onto tables, blockquotes, and code blocks.
pub fn enhance_html_for_confluence(html_body: &str) -> String {
    static RE_TAG: OnceLock<Regex> = OnceLock::new();
    static RE_ATTR_STRIP: OnceLock<Regex> = OnceLock::new();
    static RE_CODE_BLOCK: OnceLock<Regex> = OnceLock::new();

    let re_tag =
        RE_TAG.get_or_init(|| Regex::new(r"(?i)<(table|th|td|blockquote)(\b[^>]*)>").unwrap());
    let re_attr_strip = RE_ATTR_STRIP.get_or_init(|| {
        Regex::new(r#"(?i)\s+(?:class|style|border)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)"#).unwrap()
    });
    let re_code_block = RE_CODE_BLOCK.get_or_init(|| {
        Regex::new(r#"(?s)<pre><code(?:\s+class="language-[^"]+")?>(.*?)</code></pre>"#).unwrap()
    });

    let styled = re_tag
        .replace_all(html_body, |caps: &regex::Captures| {
            let tag = caps[1].to_lowercase();
            let cleaned_rest = re_attr_strip.replace_all(&caps[2], "");
            let attrs = match tag.as_str() {
                "table" => {
                    r#"class="confluenceTable" border="1" style="border-collapse: collapse; margin: 8px 0;""#
                }
                "th" => {
                    r#"class="confluenceTh" style="border: 1px solid #c1c7d0; padding: 6px 10px; background-color: #f4f5f7; font-weight: bold; text-align: left;""#
                }
                "td" => {
                    r#"class="confluenceTd" style="border: 1px solid #c1c7d0; padding: 6px 10px;""#
                }
                "blockquote" => {
                    r#"style="border-left: 3px solid #dfe1e6; padding-left: 12px; color: #5e6c84; margin: 8px 0;""#
                }
                _ => "",
            };
            format!("<{tag} {attrs}{cleaned_rest}>")
        })
        .into_owned();

    re_code_block
        .replace_all(&styled, |caps: &regex::Captures| {
            format!(
                r#"<table class="confluenceTable" border="1" style="border-collapse: collapse; width: 100%; margin: 8px 0;"><tbody><tr><td class="confluenceTd" style="border: 1px solid #c1c7d0; background-color: #f4f5f7; padding: 8px 12px;"><pre style="margin: 0; font-family: monospace; white-space: pre-wrap;">{}</pre></td></tr></tbody></table>"#,
                &caps[1]
            )
        })
        .into_owned()
}

/// Compile Markdown text to Confluence-compatible wrapped HTML.
pub fn compile_markdown_to_html(markdown_text: &str) -> String {
    let processed = convert_latex_math(markdown_text);
    let mut opts = Options::empty();
    opts.insert(Options::ENABLE_TABLES);
    opts.insert(Options::ENABLE_STRIKETHROUGH);
    opts.insert(Options::ENABLE_TASKLISTS);

    let parser = Parser::new_ext(&processed, opts);
    let mut raw_html = String::with_capacity(processed.len() * 2);
    html::push_html(&mut raw_html, parser);

    let enhanced = enhance_html_for_confluence(&raw_html);
    wrap_html(&enhanced)
}

/// Normalize HTML copied from a browser/Artifact for Confluence paste.
pub fn prepare_clipboard_html(raw_html: &str) -> String {
    static RE_BODY: OnceLock<Regex> = OnceLock::new();
    static RE_STRIP_TAGS: OnceLock<Regex> = OnceLock::new();
    static RE_META: OnceLock<Regex> = OnceLock::new();

    let re_body =
        RE_BODY.get_or_init(|| Regex::new(r"(?is)<body\b[^>]*>(.*?)</body>").unwrap());
    let re_strip = RE_STRIP_TAGS
        .get_or_init(|| Regex::new(r"(?is)<(?:style|script)\b[^>]*>.*?</(?:style|script)>").unwrap());
    let re_meta = RE_META.get_or_init(|| Regex::new(r"(?i)<meta\b[^>]*>").unwrap());

    let inner = re_body
        .captures(raw_html)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str())
        .unwrap_or(raw_html);

    let cleaned = re_strip.replace_all(inner, "");
    let cleaned = re_meta.replace_all(&cleaned, "");
    let cleaned = cleaned
        .replace("<!--StartFragment-->", "")
        .replace("<!--EndFragment-->", "");

    let enhanced = enhance_html_for_confluence(cleaned.trim());
    wrap_html(&enhanced)
}

/// Detect whether clipboard data is rendered browser HTML vs. raw Markdown from an IDE.
pub fn is_rendered_browser_html(html_text: &str, plain_text: &str) -> bool {
    static RE_SEMANTIC: OnceLock<Regex> = OnceLock::new();
    static RE_RAW_MD: OnceLock<Regex> = OnceLock::new();

    let re_semantic = RE_SEMANTIC.get_or_init(|| {
        Regex::new(r"(?i)<(h[1-6]|table|ul|ol|blockquote|strong|b|em|i|pre|p|a)\b").unwrap()
    });
    let re_raw_md = RE_RAW_MD.get_or_init(|| {
        Regex::new(r"(?m)(^|\n)(#{1,6}\s|```|\|.+\||>\s|[-*+]\s|\d+\.\s)|\*\*[^*\n]+\*\*").unwrap()
    });

    if html_text.is_empty() || !re_semantic.is_match(html_text) {
        return false;
    }
    if !plain_text.is_empty() && re_raw_md.is_match(plain_text) {
        return false;
    }
    true
}

/// Smart conversion entry point: accepts both optional HTML and plain text from clipboard.
pub fn convert_smart(html_opt: Option<&str>, plain: &str) -> Result<RichPayload, String> {
    if let Some(html_text) = html_opt {
        if is_rendered_browser_html(html_text, plain) {
            return Ok(RichPayload {
                html: prepare_clipboard_html(html_text),
                plain: plain.to_string(),
                mode: "browser-html",
            });
        }
    }

    if plain.trim().is_empty() {
        return Err("Input content is empty.".to_string());
    }

    Ok(RichPayload {
        html: compile_markdown_to_html(plain),
        plain: plain.to_string(),
        mode: "markdown",
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compiles_tables_quotes_code_and_latex() {
        let md = r#"# Spec

> Important note

| Condition | Action |
| :--- | :--- |
| $S_{\text{fill}} \le 1.04$ | $1.0\text{x} \rightarrow 8.0\text{x}$ |

$$
S_{\text{fill}} = \frac{AR_{\text{viewport}}}{AR_{\text{video}}}
$$

```rust
fn main() {}
```
"#;
        let html = compile_markdown_to_html(md);
        assert!(html.contains(r#"class="confluenceTable""#));
        assert!(html.contains("S<sub>fill</sub> ≤ 1.04"));
        assert!(html.contains("1.0x → 8.0x"));
        assert!(html.contains("S<sub>fill</sub> = AR<sub>viewport</sub> / AR<sub>video</sub>"));
        assert!(html.contains("border-left: 3px solid #dfe1e6"));
        assert!(html.contains("background-color: #f4f5f7; padding: 8px 12px;"));
    }

    #[test]
    fn cleans_duplicate_table_attrs_from_browser_html() {
        let browser = r#"<meta charset="utf-8"><table class="tw-table" style="border:0"><tr><th class="p-2">A</th></tr><tr><td style="color:red">B</td></tr></table>"#;
        let out = prepare_clipboard_html(browser);
        assert!(!out.contains("tw-table"));
        assert!(out.contains(r#"class="confluenceTable""#));
        assert_eq!(out.matches("class=").count(), 3);
    }

    #[test]
    fn distinguishes_ide_markdown_from_browser_html() {
        let ide_html = r#"<div style="font-family:mono"><span># Heading</span></div>"#;
        assert!(!is_rendered_browser_html(ide_html, "# Heading\n**bold**"));

        let web_html = r#"<h1>Heading</h1><table><tr><td>Cell</td></tr></table>"#;
        assert!(is_rendered_browser_html(web_html, "Heading\nCell"));
    }
}
