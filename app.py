from flask import Flask, jsonify, render_template
import requests
import xml.etree.ElementTree as ET
from datetime import datetime
import re

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
ATOM_NS = "http://www.w3.org/2005/Atom"


def strip_html_tags(text):
    """Remove HTML tags from text for tweet content."""
    clean = re.sub(r'<[^>]+>', ' ', text)
    clean = re.sub(r'\s+', ' ', clean).strip()
    return clean


def parse_feed(xml_text):
    root = ET.fromstring(xml_text)
    entries = []

    for entry in root.findall(f"{{{ATOM_NS}}}entry"):
        title_el = entry.find(f"{{{ATOM_NS}}}title")
        updated_el = entry.find(f"{{{ATOM_NS}}}updated")
        link_el = entry.find(f"{{{ATOM_NS}}}link[@rel='alternate']")
        content_el = entry.find(f"{{{ATOM_NS}}}content")
        id_el = entry.find(f"{{{ATOM_NS}}}id")

        title = title_el.text.strip() if title_el is not None else "Unknown Date"
        updated = updated_el.text.strip() if updated_el is not None else ""
        link = link_el.get("href") if link_el is not None else "#"
        content_html = content_el.text.strip() if content_el is not None else ""
        entry_id = id_el.text.strip() if id_el is not None else ""

        # Detect categories from h3 headers in content
        categories = re.findall(r'<h3>(.*?)</h3>', content_html)

        # Build plain text snippet for tweet generation
        plain_text = strip_html_tags(content_html)
        snippet = plain_text[:200] + "..." if len(plain_text) > 200 else plain_text

        # Format date
        try:
            dt = datetime.fromisoformat(updated.replace("Z", "+00:00"))
            formatted_date = dt.strftime("%B %d, %Y")
        except Exception:
            formatted_date = title

        entries.append({
            "id": entry_id,
            "title": title,
            "formatted_date": formatted_date,
            "updated": updated,
            "link": link,
            "content_html": content_html,
            "categories": list(set(categories)),
            "snippet": snippet,
        })

    return entries


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/feed")
def get_feed():
    try:
        headers = {"User-Agent": "Mozilla/5.0 BigQuery-Release-Tracker/1.0"}
        response = requests.get(FEED_URL, headers=headers, timeout=15)
        response.raise_for_status()

        entries = parse_feed(response.text)
        feed_updated = ""
        try:
            root = ET.fromstring(response.text)
            upd = root.find(f"{{{ATOM_NS}}}updated")
            if upd is not None:
                dt = datetime.fromisoformat(upd.text.strip().replace("Z", "+00:00"))
                feed_updated = dt.strftime("%B %d, %Y at %I:%M %p UTC")
        except Exception:
            pass

        return jsonify({
            "success": True,
            "entries": entries,
            "total": len(entries),
            "feed_updated": feed_updated,
        })
    except requests.RequestException as e:
        return jsonify({"success": False, "error": str(e)}), 500
    except ET.ParseError as e:
        return jsonify({"success": False, "error": f"XML parse error: {e}"}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
