"""
Major_FINAL_Presentation.pptx Builder
Restructures Phase 3 PPT content into Major FINAL temp.pptx template.
Maintains exact college branding, colors (#132B4C Navy, #8C1D24 Crimson, #5B6472 Slate),
card borders (#D8DEE9), white card backgrounds, minimum 14pt body text,
and inserts the Excalidraw-style architecture diagram on Slide 7.
"""
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
import os, sys

TEMPLATE_PATH = "Major FINAL temp.pptx"
OUTPUT_PATH = "Major_FINAL_Presentation.pptx"
DIAGRAM_PATH = os.path.join("docs", "architecture_diagram.png")

# Palette from Phase 3 PPT
C_NAVY     = RGBColor(0x13, 0x2B, 0x4C)   # Primary brand / headers / number badges
C_CRIMSON  = RGBColor(0x8C, 0x1D, 0x24)   # Accent / Phase tags / Warnings
C_SLATE    = RGBColor(0x5B, 0x64, 0x72)   # Subtitles / Footers
C_BORDER   = RGBColor(0xD8, 0xDE, 0xE9)   # Card border
C_WHITE    = RGBColor(0xFF, 0xFF, 0xFF)   # Card fill & badge text
C_DARK     = RGBColor(0x1C, 0x22, 0x2B)   # Body text
C_LIGHT_BG = RGBColor(0xF8, 0xFA, 0xFC)   # Light card tint (optional)
C_GREEN    = RGBColor(0x1B, 0x5E, 0x20)   # Pass / success badge

prs = Presentation(TEMPLATE_PATH)
prs.slide_width  = Inches(10.0)
prs.slide_height = Inches(5.625)

W = Inches(10.0)
H = Inches(5.625)

# Keep Slide 1 (Title), Slide 2 (Contents), Slide 3 (Thank You)
# We will update Slide 1 & Slide 2 in place, create Slides 3..14, and move/recreate Thank You as Slide 15!

def add_header(slide, title_text, category_text="MAJOR PROJECT FINAL PRESENTATION"):
    """Standard Phase 3 top header with GAT branding"""
    # College line
    txb = slide.shapes.add_textbox(Inches(0.5), Inches(0.2), Inches(9.0), Inches(0.26))
    tf = txb.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    p = tf.paragraphs[0]
    p.text = "GLOBAL ACADEMY OF TECHNOLOGY"
    p.font.name = "Times New Roman"
    p.font.size = Pt(11)
    p.font.bold = True
    p.font.color.rgb = C_NAVY

    # Dept & category line
    txb2 = slide.shapes.add_textbox(Inches(0.5), Inches(0.44), Inches(9.0), Inches(0.24))
    tf2 = txb2.text_frame; tf2.word_wrap = True; tf2.margin_left = tf2.margin_top = tf2.margin_right = tf2.margin_bottom = 0
    p2 = tf2.paragraphs[0]
    run_dept = p2.add_run()
    run_dept.text = "Department of Artificial Intelligence & Data Science   |   "
    run_dept.font.name = "Times New Roman"
    run_dept.font.size = Pt(9.5)
    run_dept.font.color.rgb = C_SLATE
    run_cat = p2.add_run()
    run_cat.text = category_text
    run_cat.font.name = "Times New Roman"
    run_cat.font.size = Pt(9.5)
    run_cat.font.bold = True
    run_cat.font.color.rgb = C_CRIMSON

    # Slide Title
    txb3 = slide.shapes.add_textbox(Inches(0.5), Inches(0.72), Inches(9.0), Inches(0.42))
    tf3 = txb3.text_frame; tf3.word_wrap = True; tf3.margin_left = tf3.margin_top = tf3.margin_right = tf3.margin_bottom = 0
    p3 = tf3.paragraphs[0]
    p3.text = title_text
    p3.font.name = "Times New Roman"
    p3.font.size = Pt(20)
    p3.font.bold = True
    p3.font.color.rgb = C_NAVY

def add_footer(slide, slide_num):
    """Standard footer: left project title, right slide number"""
    txb = slide.shapes.add_textbox(Inches(0.5), Inches(5.32), Inches(8.0), Inches(0.24))
    tf = txb.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    p = tf.paragraphs[0]
    p.text = "Agentic AI-Driven Honeypot for Autonomous Scam Detection and Threat Intelligence Extraction"
    p.font.name = "Times New Roman"
    p.font.size = Pt(8)
    p.font.color.rgb = C_SLATE

    txb2 = slide.shapes.add_textbox(Inches(9.0), Inches(5.32), Inches(0.5), Inches(0.24))
    tf2 = txb2.text_frame; tf2.margin_left = tf2.margin_top = tf2.margin_right = tf2.margin_bottom = 0
    p2 = tf2.paragraphs[0]
    p2.alignment = PP_ALIGN.RIGHT
    p2.text = str(slide_num)
    p2.font.name = "Times New Roman"
    p2.font.size = Pt(9)
    p2.font.bold = True
    p2.font.color.rgb = C_SLATE

def add_card(slide, left, top, width, height, fill=C_WHITE, border=C_BORDER, lw_pt=1.0):
    """Phase 3 clean white card with subtle slate border"""
    card = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, left, top, width, height)
    card.fill.solid()
    card.fill.fore_color.rgb = fill
    card.line.color.rgb = border
    card.line.width = Pt(lw_pt)
    return card

def add_badge(slide, left, top, size=0.45, text="1", fill=C_NAVY, text_color=C_WHITE, font_size=13):
    """Square badge with number/symbol, matching Phase 3 style"""
    b = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, left, top, Inches(size), Inches(size))
    b.fill.solid()
    b.fill.fore_color.rgb = fill
    b.line.color.rgb = fill
    tf = b.text_frame
    tf.word_wrap = False
    tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    run = p.add_run()
    run.text = text
    run.font.name = "Times New Roman"
    run.font.size = Pt(font_size)
    run.font.bold = True
    run.font.color.rgb = text_color
    return b

print("Starting presentation build...")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 1: Title Slide (Update Template Slide 1 in-place)
# ════════════════════════════════════════════════════════════════════════════
s1 = prs.slides[0]

# Update Text Box 4 (Title & Project code)
tb_title = None
tb_team = None
for shape in s1.shapes:
    if shape.name == "Text Box 4":
        tb_title = shape
    elif shape.name == "object 2":
        tb_team = shape

if tb_title:
    sp_elem = tb_title.element
    sp_elem.getparent().remove(sp_elem)

tb_new_title = s1.shapes.add_textbox(Inches(0.90), Inches(1.26), Inches(8.19), Inches(2.0))
tf = tb_new_title.text_frame
tf.word_wrap = True
p1 = tf.paragraphs[0]
p1.alignment = PP_ALIGN.CENTER
r1 = p1.add_run()
r1.text = "MAJOR PROJECT | ADS23706\n"
r1.font.name = "Times New Roman"
r1.font.size = Pt(14)
r1.font.bold = True
r1.font.color.rgb = C_CRIMSON

p2 = tf.add_paragraph()
p2.alignment = PP_ALIGN.CENTER
r2 = p2.add_run()
r2.text = "Agentic AI-Driven Honeypot for Autonomous\nScam Detection and Threat Intelligence Extraction"
r2.font.name = "Times New Roman"
r2.font.size = Pt(22)
r2.font.bold = True
r2.font.color.rgb = C_NAVY

if tb_team and tb_team.has_text_frame:
    tf = tb_team.text_frame
    tf.clear()
    
    # Team title
    p_th = tf.paragraphs[0]
    r_th = p_th.add_run()
    r_th.text = "Team Members: "
    r_th.font.name = "Times New Roman"
    r_th.font.size = Pt(13)
    r_th.font.bold = True
    r_th.font.color.rgb = C_NAVY
    
    r_tm = p_th.add_run()
    r_tm.text = "Chaitanya A M (1GA23AD011),  Emmanuel Lara (1GA23AD015),  Naval C N (1GA23AD034)\n"
    r_tm.font.name = "Times New Roman"
    r_tm.font.size = Pt(12)
    r_tm.font.color.rgb = C_DARK

    p_g = tf.add_paragraph()
    r_gh = p_g.add_run()
    r_gh.text = "Under the Guidance of: "
    r_gh.font.name = "Times New Roman"
    r_gh.font.size = Pt(13)
    r_gh.font.bold = True
    r_gh.font.color.rgb = C_NAVY

    r_gm = p_g.add_run()
    r_gm.text = "Dr. Ugranada Channabasava, Associate Professor, Dept. of AI & DS, GAT"
    r_gm.font.name = "Times New Roman"
    r_gm.font.size = Pt(12)
    r_gm.font.color.rgb = C_DARK

print("Slide 1 Title updated.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 2: Presentation Contents (Update Template Slide 2 in-place)
# ════════════════════════════════════════════════════════════════════════════
s2 = prs.slides[1]
# Clear existing shapes on Slide 2 and rebuild with Phase 3 card grid
for shape in list(s2.shapes):
    sp_elem = shape.element
    sp_elem.getparent().remove(sp_elem)

add_header(s2, "Presentation Contents")
add_footer(s2, 2)

contents_items = [
    (1, "Introduction"),
    (2, "Literature Survey"),
    (3, "Problem Statement"),
    (4, "Project Objectives"),
    (5, "Design – Overall System Architecture"),
    (6, "Methodology"),
    (7, "Implementation"),
    (8, "Results & Testing"),
    (9, "Conclusion and Future Work"),
    (10, "References"),
]

# 2 columns x 5 rows grid
col_w = Inches(4.35)
card_h = Inches(0.65)
y_start = Inches(1.28)
y_gap = Inches(0.76)

for idx, (cnum, ctext) in enumerate(contents_items):
    col = idx // 5
    row = idx % 5
    x = Inches(0.5) if col == 0 else Inches(5.15)
    y = y_start + row * y_gap
    
    # White card
    add_card(s2, x, y, col_w, card_h)
    # Number badge
    add_badge(s2, x + Inches(0.12), y + Inches(0.12), size=0.41, text=str(cnum), fill=C_NAVY, font_size=13)
    # Label
    txb = s2.shapes.add_textbox(x + Inches(0.65), y + Inches(0.14), col_w - Inches(0.75), Inches(0.38))
    tf = txb.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    p = tf.paragraphs[0]
    p.text = ctext
    p.font.name = "Times New Roman"
    p.font.size = Pt(14)
    p.font.bold = True
    p.font.color.rgb = C_NAVY

print("Slide 2 Contents updated.")

# Keep reference to Slide 3 (Thank You slide in template) so we can place it last
thank_you_slide = prs.slides[2]

# Helper to create a new content slide using blank layout (layout 6)
blank_layout = prs.slide_layouts[6]

def new_slide(title_text, slide_num):
    s = prs.slides.add_slide(blank_layout)
    add_header(s, title_text)
    add_footer(s, slide_num)
    return s

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 3: Introduction (Exact Phase 3 Content)
# ════════════════════════════════════════════════════════════════════════════
s3 = new_slide("Introduction", 3)

# Top context callout banner
c_top = add_card(s3, Inches(0.5), Inches(1.25), Inches(9.0), Inches(0.62), fill=RGBColor(0xFA,0xFA,0xFB), border=C_BORDER)
tb_top = s3.shapes.add_textbox(Inches(0.65), Inches(1.31), Inches(8.7), Inches(0.50))
tf = tb_top.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
r_alert = p.add_run()
r_alert.text = "National Cyber Threat Context: "
r_alert.font.name = "Times New Roman"
r_alert.font.size = Pt(12)
r_alert.font.bold = True
r_alert.font.color.rgb = C_CRIMSON
r_body = p.add_run()
r_body.text = "According to CERT-In, India reported over 1.5 million cybersecurity incidents in 2023, with UPI fraud alone crossing ₹1,000 crore in losses. Attackers target victims interactively across Telegram and WhatsApp."
r_body.font.name = "Times New Roman"
r_body.font.size = Pt(12)
r_body.font.color.rgb = C_DARK

# 3 Horizontal Cards (Attacker, Honeypot, Agent)
intro_cards = [
    ("⚠", "Attacker",
     "Modern cyber attackers exploit human psychology rather than system vulnerabilities — using phishing, impersonation, and UPI-based financial fraud that relies on real-time interaction, urgency, and manipulation.",
     C_CRIMSON),
    ("⛶", "Honeypot",
     "A honeypot mimics vulnerable systems to attract and monitor malicious activity. Traditional honeypots are passive — they log attacker behaviour but never engage, which limits their use against interactive scams.",
     C_NAVY),
    ("◉", "Agent",
     "An intelligent agent perceives, decides, and acts autonomously. Here, the agent is a conversational entity that engages the scammer, adapts its replies dynamically, and strategically extracts financial details and phishing links.",
     RGBColor(0x1B, 0x5E, 0x20))
]

y_pos = Inches(2.00)
c_h = Inches(0.98)
gap = Inches(1.08)

for idx, (sym, ctitle, cdesc, bcol) in enumerate(intro_cards):
    y = y_pos + idx * gap
    add_card(s3, Inches(0.5), y, Inches(9.0), c_h)
    add_badge(s3, Inches(0.7), y + Inches(0.24), size=0.5, text=sym, fill=bcol, font_size=15)
    
    # Title & description
    tb = s3.shapes.add_textbox(Inches(1.35), y + Inches(0.12), Inches(8.0), Inches(0.74))
    tf = tb.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    p1 = tf.paragraphs[0]
    p1.text = ctitle
    p1.font.name = "Times New Roman"
    p1.font.size = Pt(14)
    p1.font.bold = True
    p1.font.color.rgb = bcol

    p2 = tf.add_paragraph()
    p2.text = cdesc
    p2.font.name = "Times New Roman"
    p2.font.size = Pt(12.5)
    p2.font.color.rgb = C_DARK

print("Slide 3 Introduction created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 4: Literature Survey (Table + Research Gap Line)
# ════════════════════════════════════════════════════════════════════════════
s4 = new_slide("Literature Survey", 4)

# Table shape
t_rows = 6
t_cols = 3
t_left = Inches(0.5)
t_top = Inches(1.22)
t_w = Inches(9.0)
t_h = Inches(3.25)

tbl_shape = s4.shapes.add_table(t_rows, t_cols, t_left, t_top, t_w, t_h)
tbl = tbl_shape.table
tbl.columns[0].width = Inches(2.6)
tbl.columns[1].width = Inches(3.4)
tbl.columns[2].width = Inches(3.0)

table_data = [
    ("Title, Author & Year", "Overview", "Drawbacks"),
    ("Detecting Phishing Attacks Using Machine Learning\n(Mohammad et al., 2022)",
     "Uses ML models to classify phishing URLs and messages based on features.",
     "No interaction with the attacker; purely detection-based."),
    ("Conversational AI for Social Engineering Detection\n(Chen et al., 2023)",
     "Uses NLP to identify scam conversations inside chat systems.",
     "Cannot continue the conversation or extract intelligence."),
    ("Intelligent Honeypots for Cyber Defense\n(Fan & Fernandez, 2021)",
     "Enhances honeypots with adaptive behavior.",
     "Focuses on network attacks, not social engineering scams."),
    ("UPI Fraud Detection Using Data Mining\n(Sharma et al., 2023)",
     "Detects fraudulent transactions using behavioral patterns.",
     "Works only after fraud occurs; no prevention or interaction."),
    ("LLM-Based Chatbots for Cybersecurity Applications\n(Zhang et al., 2024)",
     "Uses large language models for cybersecurity automation.",
     "Lacks structured extraction and controlled agent behavior.")
]

for ri, row in enumerate(table_data):
    for ci, val in enumerate(row):
        cell = tbl.cell(ri, ci)
        cell.text = val
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = cell.text_frame.paragraphs[0]
        p.font.name = "Times New Roman"
        if ri == 0:
            p.font.size = Pt(13)
            p.font.bold = True
            p.font.color.rgb = C_WHITE
            cell.fill.solid()
            cell.fill.fore_color.rgb = C_NAVY
        else:
            p.font.size = Pt(11)
            p.font.color.rgb = C_DARK
            cell.fill.solid()
            cell.fill.fore_color.rgb = C_WHITE if ri % 2 == 1 else RGBColor(0xF5, 0xF7, 0xFA)

# Research gap callout box below table
add_card(s4, Inches(0.5), Inches(4.58), Inches(9.0), Inches(0.62), fill=RGBColor(0xFF,0xF8,0xE1), border=RGBColor(0xF9,0xA8,0x25))
tb_gap = s4.shapes.add_textbox(Inches(0.65), Inches(4.66), Inches(8.7), Inches(0.46))
tf = tb_gap.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
r1 = p.add_run()
r1.text = "Research Gap: "
r1.font.name = "Times New Roman"
r1.font.size = Pt(13)
r1.font.bold = True
r1.font.color.rgb = RGBColor(0xE6,0x51,0x00)
r2 = p.add_run()
r2.text = "No existing work combines detection + active multi-persona engagement + automatic intelligence extraction + auto-blocking."
r2.font.name = "Times New Roman"
r2.font.size = Pt(13)
r2.font.bold = True
r2.font.color.rgb = C_DARK

print("Slide 4 Literature Survey created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 5: Problem Statement (ONE PARAGRAPH ONLY, NO BULLETS)
# ════════════════════════════════════════════════════════════════════════════
s5 = new_slide("Problem Statement", 5)

add_card(s5, Inches(0.5), Inches(1.35), Inches(9.0), Inches(3.70), fill=C_WHITE, border=C_BORDER)

# Red accent badge on top of card
add_badge(s5, Inches(0.8), Inches(1.65), size=0.55, text="❗", fill=C_CRIMSON, font_size=18)

tb_ps = s5.shapes.add_textbox(Inches(1.5), Inches(1.60), Inches(7.7), Inches(3.20))
tf = tb_ps.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p_head = tf.paragraphs[0]
p_head.text = "The Core Challenge in Modern Scam Defense"
p_head.font.name = "Times New Roman"
p_head.font.size = Pt(16)
p_head.font.bold = True
p_head.font.color.rgb = C_NAVY

p_body = tf.add_paragraph()
p_body.space_before = Pt(14)
p_body.line_spacing = 1.3
r_body = p_body.add_run()
r_body.text = (
    "Online scammers now use apps like Telegram and WhatsApp to cheat people through phishing links, "
    "fake UPI requests, fake jobs and impersonation. Existing tools have two gaps: scam detectors only block "
    "or flag a message and never collect any evidence, and normal honeypots only sit and watch without talking "
    "to the attacker. Because of this, important details such as UPI IDs, bank accounts, QR codes and phishing links "
    "are lost, and the same scammer can attack again. So the problem is to build a system that can detect a scam message, "
    "talk to the scammer on its own using a believable victim persona that does not look like a bot, and automatically "
    "collect and block the attacker."
)
r_body.font.name = "Times New Roman"
r_body.font.size = Pt(14)
r_body.font.color.rgb = C_DARK

print("Slide 5 Problem Statement created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 6: Objectives (5 simple English items in cards)
# ════════════════════════════════════════════════════════════════════════════
s6 = new_slide("Project Objectives", 6)

objectives = [
    (1, "Detect Scam Type in Real Time",
     "Identify social engineering vectors (electricity bill threats, bank KYC freeze, job/task scams, crypto investment) dynamically in under 350 ms."),
    (2, "Engage with 3 Targeted Personas",
     "Sustain believable conversations using 3 culturally authentic Indian personas chosen by scam type: Kamla Devi (65yo), Rohan Sharma (21yo), or Rajesh Uncle (52yo)."),
    (3, "Act Human (Anti-Fingerprinting)",
     "Defeat attacker bot-detection probes with Gaussian typing delay (reading time + typing speed + pauses) and natural mobile typos."),
    (4, "Deep Multi-Modal Threat Extraction",
     "Autonomously decode NPCI UPI QR codes (upi://pay), 2-tier UPI regex, bank/IFSC details, phone numbers, and cross-reference links with URLhaus."),
    (5, "Persist, Auto-Block & SOC Dashboard",
     "Organize collected evidence into normalized JSON records, automatically blacklist confirmed scammers in the database, and display live alerts on a SOC dashboard.")
]

y_pos = Inches(1.22)
c_h = Inches(0.72)
gap = Inches(0.80)

for cnum, title_o, desc_o in objectives:
    add_card(s6, Inches(0.5), y_pos, Inches(9.0), c_h)
    add_badge(s6, Inches(0.65), y_pos + Inches(0.14), size=0.44, text=str(cnum), fill=C_NAVY, font_size=13)
    
    tb = s6.shapes.add_textbox(Inches(1.25), y_pos + Inches(0.08), Inches(8.1), Inches(0.56))
    tf = tb.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    p1 = tf.paragraphs[0]
    p1.text = title_o
    p1.font.name = "Times New Roman"
    p1.font.size = Pt(14)
    p1.font.bold = True
    p1.font.color.rgb = C_NAVY

    p2 = tf.add_paragraph()
    p2.text = desc_o
    p2.font.name = "Times New Roman"
    p2.font.size = Pt(12)
    p2.font.color.rgb = C_DARK
    
    y_pos += gap

print("Slide 6 Objectives created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 7: Design – Overall System Architecture (Full-Slide Diagram)
# ════════════════════════════════════════════════════════════════════════════
s7 = new_slide("Design – Overall System Architecture", 7)

if os.path.exists(DIAGRAM_PATH):
    # Insert diagram image centered nicely
    diag_left = Inches(0.5)
    diag_top = Inches(1.20)
    diag_w = Inches(9.0)
    diag_h = Inches(4.0)
    s7.shapes.add_picture(DIAGRAM_PATH, diag_left, diag_top, width=diag_w, height=diag_h)
    print("Slide 7 Architecture diagram inserted.")
else:
    print(f"[WARNING] Diagram image not found at {DIAGRAM_PATH}")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 8: Methodology (1/2) - Steps 1 to 3
# ════════════════════════════════════════════════════════════════════════════
s8 = new_slide("Methodology (1/2)", 8)

meth_1 = [
    (1, "Ingest & Screening Layer",
     "• Every inbound Telegram message routes via n8n webhook to Express backend.\n"
     "• Whitelist bypass check skips trusted friends/contacts immediately.\n"
     "• Automated firewall halts already-flagged scammers before invoking agent.\n"
     "• Per-chat request serializer queues incoming messages to avoid race conditions.",
     C_NAVY),
    (2, "Real-Time Scam Scoring (Groq LPU)",
     "• Unscreened chats are evaluated using ultra-fast Groq LPU (openai/gpt-oss-20b).\n"
     "• Assigns scam likelihood score from 0 to 10 in <350 ms at zero marginal API cost.\n"
     "• Smart Silent Mode: Neutral greetings (score ≤ 2) remain silent to protect honeypot cover.\n"
     "• Confirmed scams (score ≥ 3) immediately activate persona engagement.",
     C_CRIMSON),
    (3, "Dynamic Persona Routing",
     "• Dynamic demographic routing activates authentic victim personas based on scam category:\n"
     "  - Kamla Devi (65yo retired teacher): Electricity bill cutoffs, bank KYC, authority threats.\n"
     "  - Rohan Sharma (21yo broke student): Telegram tasks, YouTube like gigs, quick jobs.\n"
     "  - Rajesh Uncle (52yo merchant): Crypto arbitrage, forex trading, stock insider tips.\n"
     "• Stalling State Machine drives 5 stages: Panic Hook → App Error → Payment Fail → OTP Confusion.",
     RGBColor(0x4A, 0x14, 0x8C))
]

y_pos = Inches(1.22)
c_h = Inches(1.24)
gap = Inches(1.34)

for cnum, title_m, desc_m, col_m in meth_1:
    add_card(s8, Inches(0.5), y_pos, Inches(9.0), c_h)
    add_badge(s8, Inches(0.7), y_pos + Inches(0.16), size=0.48, text=str(cnum), fill=col_m, font_size=14)
    
    tb = s8.shapes.add_textbox(Inches(1.35), y_pos + Inches(0.10), Inches(8.0), Inches(1.05))
    tf = tb.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    p1 = tf.paragraphs[0]
    p1.text = title_m
    p1.font.name = "Times New Roman"
    p1.font.size = Pt(14)
    p1.font.bold = True
    p1.font.color.rgb = col_m

    p2 = tf.add_paragraph()
    p2.text = desc_m
    p2.font.name = "Times New Roman"
    p2.font.size = Pt(11.5)
    p2.font.color.rgb = C_DARK
    
    y_pos += gap

print("Slide 8 Methodology (1/2) created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 9: Methodology (2/2) - Steps 4 to 6
# ════════════════════════════════════════════════════════════════════════════
s9 = new_slide("Methodology (2/2)", 9)

meth_2 = [
    (4, "Human-Like Evasion Model (Anti-Fingerprinting)",
     "• Dual-stage Gaussian delay model prevents scammers from detecting automated bots:\n"
     "  T_delay = T_think(Lin) + (Lout · k_type) + W · τ_pause + Jitter (envelope: 3.8s to 22s).\n"
     "• Phonetic Hinglish typo perturbation injects realistic mobile typos (pls, acc, paymnt) at P = 0.22.\n"
     "• Ensures non-deterministic response latency matching real human behavior.",
     RGBColor(0xC2, 0x18, 0x5B)),
    (5, "Deep Forensic Threat Extraction & Enrichment",
     "• Multi-Modal NPCI QR URI Decoding: binary QR buffer decoded to extract upi://pay parameters.\n"
     "• 2-Tier Indian UPI Regex Engine: matches high-confidence VPAs and bank handles (@ybl, @sbi, @icici).\n"
     "• Parallel Extraction: pulls bank accounts, IFSC codes, phishing URLs, and phone numbers.\n"
     "• Threat Enrichment: queries URLhaus (Abuse.ch) API and scores suspicious TLDs (.top, .xyz).",
     RGBColor(0x15, 0x65, 0xC0)),
    (6, "Persistence, Auto-Blocking & SOC Telemetry",
     "• Records stored in MongoDB Atlas across Conversations, AttackerProfiles, and KnownContacts.\n"
     "• Automated Firewall Enforcement: confirmed scammers are blacklisted instantly without human delay.\n"
     "• React SOC Console: provides visual telemetry, transcript playback, IOC viewer, and 1-click toggles.",
     RGBColor(0x00, 0x69, 0x5C))
]

y_pos = Inches(1.22)
c_h = Inches(1.24)
gap = Inches(1.34)

for cnum, title_m, desc_m, col_m in meth_2:
    add_card(s9, Inches(0.5), y_pos, Inches(9.0), c_h)
    add_badge(s9, Inches(0.7), y_pos + Inches(0.16), size=0.48, text=str(cnum), fill=col_m, font_size=14)
    
    tb = s9.shapes.add_textbox(Inches(1.35), y_pos + Inches(0.10), Inches(8.0), Inches(1.05))
    tf = tb.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    p1 = tf.paragraphs[0]
    p1.text = title_m
    p1.font.name = "Times New Roman"
    p1.font.size = Pt(14)
    p1.font.bold = True
    p1.font.color.rgb = col_m

    p2 = tf.add_paragraph()
    p2.text = desc_m
    p2.font.name = "Times New Roman"
    p2.font.size = Pt(11.5)
    p2.font.color.rgb = C_DARK
    
    y_pos += gap

print("Slide 9 Methodology (2/2) created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 10: Implementation (All Modules Complete)
# ════════════════════════════════════════════════════════════════════════════
s10 = new_slide("Implementation", 10)

# Left Column: Monorepo Modules (Card)
add_card(s10, Inches(0.5), Inches(1.22), Inches(4.5), Inches(3.95))
tb_mod = s10.shapes.add_textbox(Inches(0.65), Inches(1.32), Inches(4.2), Inches(3.75))
tf = tb_mod.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.text = "Completed Modules (Monorepo)"
p.font.name = "Times New Roman"
p.font.size = Pt(14)
p.font.bold = True
p.font.color.rgb = C_NAVY

modules_text = (
    "• backend/ : Express + Mongoose REST API; Conversation, AttackerProfile schemas; "
    "whitelist/firewall checks; per-chat request serializer.\n"
    "• agent/ : LangGraph state machine (graphGroq.js primary); dynamic persona routing "
    "(persona.js); anti-fingerprinting delay (antiFingerprint.js); QR & regex (multimodalExtractor.js, extractor.js).\n"
    "• threatEnricher.js : URLhaus Abuse.ch API queries & suspicious domain heuristic scoring.\n"
    "• dashboard/ : React + Vite SOC console — alert feed, IOC metadata viewer, transcript inspector (App.jsx, KnownContactsPanel.jsx).\n"
    "• n8n/ : Exported Telegram webhook workflow.\n"
    "• docs/schema.md : Threat intelligence JSON schema.\n"
    "• Test Suites : verify_upgrades.mjs, evaluate_ieee_benchmark.mjs, collect_live_metrics.mjs."
)
p_b = tf.add_paragraph()
p_b.space_before = Pt(6)
p_b.text = modules_text
p_b.font.name = "Times New Roman"
p_b.font.size = Pt(11)
p_b.font.color.rgb = C_DARK

# Right Top Column: REST Endpoints Table
add_card(s10, Inches(5.15), Inches(1.22), Inches(4.35), Inches(2.65))
tb_api_head = s10.shapes.add_textbox(Inches(5.30), Inches(1.32), Inches(4.0), Inches(0.3))
tf = tb_api_head.text_frame; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.text = "Implemented API Endpoints"
p.font.name = "Times New Roman"
p.font.size = Pt(14)
p.font.bold = True
p.font.color.rgb = C_NAVY

# API table
tbl_shape = s10.shapes.add_table(6, 2, Inches(5.25), Inches(1.65), Inches(4.15), Inches(2.1))
tbl = tbl_shape.table
tbl.columns[0].width = Inches(0.85)
tbl.columns[1].width = Inches(3.30)
api_rows = [
    ("Method", "Endpoint & Description"),
    ("POST", "/api/honeypot/incoming — ingest & engage"),
    ("GET", "/api/honeypot/alerts — live flagged scam feed"),
    ("GET", "/api/honeypot/conversations/:id — transcript"),
    ("POST", "/api/honeypot/block-toggle — firewall toggle"),
    ("POST", "/api/honeypot/whitelist — contact whitelist")
]
for ri, (m, ep) in enumerate(api_rows):
    cell_m = tbl.cell(ri, 0)
    cell_ep = tbl.cell(ri, 1)
    cell_m.text = m
    cell_ep.text = ep
    for cell in (cell_m, cell_ep):
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = cell.text_frame.paragraphs[0]
        p.font.name = "Times New Roman"
        if ri == 0:
            p.font.size = Pt(11)
            p.font.bold = True
            p.font.color.rgb = C_WHITE
            cell.fill.solid()
            cell.fill.fore_color.rgb = C_NAVY
        else:
            p.font.size = Pt(10)
            p.font.color.rgb = C_DARK
            cell.fill.solid()
            cell.fill.fore_color.rgb = C_WHITE if ri % 2 == 1 else RGBColor(0xF5, 0xF7, 0xFA)

# Right Bottom Column: Tech Stack Card
add_card(s10, Inches(5.15), Inches(3.98), Inches(4.35), Inches(1.19))
tb_tech = s10.shapes.add_textbox(Inches(5.30), Inches(4.06), Inches(4.0), Inches(1.0))
tf = tb_tech.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.text = "Technology Stack"
p.font.name = "Times New Roman"
p.font.size = Pt(13)
p.font.bold = True
p.font.color.rgb = C_NAVY

p2 = tf.add_paragraph()
p2.space_before = Pt(4)
p2.text = "Node.js / Express • MongoDB Atlas • LangGraph • Groq LPU (openai/gpt-oss-20b) • React + Vite • n8n"
p2.font.name = "Times New Roman"
p2.font.size = Pt(11.5)
p2.font.color.rgb = C_DARK

print("Slide 10 Implementation created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 11: Results & Testing (1/2) - Upgrades, 12-Scenario Benchmark, Latency
# ════════════════════════════════════════════════════════════════════════════
s11 = new_slide("Results & Testing (1/2)", 11)

# Card 1: Upgrade Test Suite (verify_upgrades.mjs)
add_card(s11, Inches(0.5), Inches(1.22), Inches(4.35), Inches(2.25))
tb_t1 = s11.shapes.add_textbox(Inches(0.65), Inches(1.32), Inches(4.0), Inches(2.0))
tf = tb_t1.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.text = "Upgrade Test Suite (verify_upgrades.mjs)"
p.font.name = "Times New Roman"
p.font.size = Pt(14)
p.font.bold = True
p.font.color.rgb = C_NAVY

tests = [
    ("Personas Availability", "Kamla Devi, Rohan Sharma, Rajesh Uncle", "PASS"),
    ("Anti-Fingerprinting", "Gaussian delay envelope (~3.8s–22s) & typos", "PASS"),
    ("Multi-Modal UPI QR", "NPCI UPI URI decode & OCR extraction", "PASS"),
    ("Threat Enrichment", "URLhaus API & Domain risk heuristics", "PASS")
]
for tname, tdetail, tstatus in tests:
    p_t = tf.add_paragraph()
    p_t.space_before = Pt(3)
    r1 = p_t.add_run()
    r1.text = f"• {tname}: "
    r1.font.name = "Times New Roman"
    r1.font.size = Pt(11)
    r1.font.bold = True
    r1.font.color.rgb = C_DARK

    r2 = p_t.add_run()
    r2.text = f"[{tstatus}] "
    r2.font.name = "Times New Roman"
    r2.font.size = Pt(11)
    r2.font.bold = True
    r2.font.color.rgb = C_GREEN

    r3 = p_t.add_run()
    r3.text = f"— {tdetail}"
    r3.font.name = "Times New Roman"
    r3.font.size = Pt(10.5)
    r3.font.color.rgb = C_SLATE

# Card 2: 80-Sample Real Groq Benchmark (run_real_evaluation.mjs)
add_card(s11, Inches(5.15), Inches(1.22), Inches(4.35), Inches(2.25))
tb_t2 = s11.shapes.add_textbox(Inches(5.30), Inches(1.32), Inches(4.0), Inches(2.0))
tf = tb_t2.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.text = "Empirical Groq LPU Benchmark (N=80)"
p.font.name = "Times New Roman"
p.font.size = Pt(14)
p.font.bold = True
p.font.color.rgb = C_NAVY

p_sub = tf.add_paragraph()
r_sub = p_sub.add_run()
r_sub.text = "Real LLM inference on Groq LPU (openai/gpt-oss-20b)"
r_sub.font.name = "Times New Roman"
r_sub.font.size = Pt(10.5)
r_sub.font.bold = True
r_sub.font.color.rgb = C_GREEN

bench_metrics = [
    ("Total Samples Evaluated", "80 (55 Indian Scams, 25 Benign Chats)"),
    ("Classification Metrics", "TP=55, TN=24, FP=1 [B08], FN=0 (98.75% Acc)"),
    ("Precision / Recall / F1", "98.21% / 100.00% / 0.99 (99.10% F1-Score)"),
    ("Persona Routing Accuracy", "96.36% (53/55 correctly routed)"),
    ("Mean E2E Latency", "4,797 ms (Min: 701 ms, Max: 22,949 ms)")
]
for mlbl, mval in bench_metrics:
    p_m = tf.add_paragraph()
    p_m.space_before = Pt(2.5)
    r1 = p_m.add_run()
    r1.text = f"• {mlbl}: "
    r1.font.name = "Times New Roman"
    r1.font.size = Pt(10.5)
    r1.font.bold = True
    r1.font.color.rgb = C_DARK

    r2 = p_m.add_run()
    r2.text = mval
    r2.font.name = "Times New Roman"
    r2.font.size = Pt(10.5)
    r2.font.color.rgb = C_NAVY

# Card 3: Execution Latency & Cost Profile (Bottom Full Width)
add_card(s11, Inches(0.5), Inches(3.58), Inches(9.0), Inches(1.59))
tb_t3 = s11.shapes.add_textbox(Inches(0.65), Inches(3.68), Inches(8.7), Inches(1.4))
tf = tb_t3.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.text = "Architectural Latency & Cost Profile (Script Runs)"
p.font.name = "Times New Roman"
p.font.size = Pt(14)
p.font.bold = True
p.font.color.rgb = C_NAVY

latency_text = (
    "• End-to-End Benchmark Latency (N=80 live run): Mean 4,797 ms (min 701 ms, max 22,949 ms, incl. DB writes).\n"
    "• Response-Delay Distribution (2,000 samples/persona): Kamla Devi 20.2 s (±1.9 s, max 22.0 s) | "
    "Rajesh Uncle 16.6 s (±2.2 s) | Rohan Sharma 12.5 s (±1.9 s). Engaged benchmark avg: 17.3 s.\n"
    "• Marginal Operating API Cost: ₹0.000 / $0.000 (Free-tier open-weights deployment on Groq LPUs)."
)
p_lat = tf.add_paragraph()
p_lat.space_before = Pt(4)
p_lat.text = latency_text
p_lat.font.name = "Times New Roman"
p_lat.font.size = Pt(11.5)
p_lat.font.color.rgb = C_DARK

print("Slide 11 Results (1/2) created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 12: Results & Testing (2/2) - Simulated Sessions, Case Studies & Screenshots
# ════════════════════════════════════════════════════════════════════════════
s12 = new_slide("Results & Testing (2/2)", 12)

# Card 1: Dynamic Adversary Engagements (run_real_evaluation.mjs)
add_card(s12, Inches(0.5), Inches(1.22), Inches(4.35), Inches(2.25))
tb_s1 = s12.shapes.add_textbox(Inches(0.65), Inches(1.30), Inches(4.05), Inches(2.1))
tf = tb_s1.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.text = "Live Dynamic Adversary Engagements"
p.font.name = "Times New Roman"
p.font.size = Pt(14)
p.font.bold = True
p.font.color.rgb = C_NAVY

p_sub = tf.add_paragraph()
r_sub = p_sub.add_run()
r_sub.text = "Adversary-in-the-Loop attacks against live backend engine\n(Telegram API -> Backend -> Groq -> MongoDB Atlas)"
r_sub.font.name = "Times New Roman"
r_sub.font.size = Pt(10.0)
r_sub.font.bold = True
r_sub.font.color.rgb = C_GREEN

sim_stats = (
    "• Total Conversations in DB: 93 Conversations (MongoDB Atlas)\n"
    "• Flagged Attacker Profiles: 50 Profiles stored in database\n"
    "• Multi-Turn Session Depth: 4–7 turns / session sustained\n"
    "• Engaged Benchmark Delay: 17.3 s mean (56 engaged samples)\n"
    "• Harvested Test IOCs: 5 Unique UPI IDs, 3 URLs/deep-links, 4 Aliases\n"
    "• Note: Synthetic test sessions, not real criminal operators"
)
p_stats = tf.add_paragraph()
p_stats.space_before = Pt(2)
p_stats.text = sim_stats
p_stats.font.name = "Times New Roman"
p_stats.font.size = Pt(10.5)
p_stats.font.color.rgb = C_DARK

# Card 2: Simulated Scenarios Case Studies
add_card(s12, Inches(5.15), Inches(1.22), Inches(4.35), Inches(2.25))
tb_s2 = s12.shapes.add_textbox(Inches(5.30), Inches(1.30), Inches(4.05), Inches(2.1))
tf = tb_s2.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.text = "Conversation Case Studies (Simulated)"
p.font.name = "Times New Roman"
p.font.size = Pt(14)
p.font.bold = True
p.font.color.rgb = C_NAVY

case_studies = (
    "• Case Study 1 (Electricity Bill Scam - Kamla Devi):\n"
    "  Scammer threatened immediate power cut for ₹3,450. Kamla Devi persona "
    "pretended app failure on powerdiscom.bill@sbi. Scammer disclosed backup UPI "
    "electricity.emergency@hdfcbank, revealing secondary mule account.\n\n"
    "• Case Study 2 (YouTube Task Scam - Rohan Sharma):\n"
    "  Scammer offered ₹3,000–5,000/day for video likes. Rohan played a broke student. "
    "Extracted @HrPriyaOnline handle, phishing portal, and corporate UPI viptasks.reward@icici."
)
p_cs = tf.add_paragraph()
p_cs.space_before = Pt(4)
p_cs.text = case_studies
p_cs.font.name = "Times New Roman"
p_cs.font.size = Pt(10.5)
p_cs.font.color.rgb = C_DARK

# Dashed Screenshot Placeholders (Bottom)
# Screenshot 1: Telegram Chat
dash_c1 = s12.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.5), Inches(3.58), Inches(4.35), Inches(1.59))
dash_c1.fill.solid()
dash_c1.fill.fore_color.rgb = RGBColor(0xFA, 0xFA, 0xFC)
dash_c1.line.color.rgb = C_NAVY
dash_c1.line.width = Pt(1.5)
dash_c1.line.dash_style = 2  # dashed

tb_d1 = s12.shapes.add_textbox(Inches(0.65), Inches(4.15), Inches(4.05), Inches(0.5))
tf = tb_d1.text_frame; tf.word_wrap = True
p = tf.paragraphs[0]
p.alignment = PP_ALIGN.CENTER
r = p.add_run()
r.text = "[ADD SCREENSHOT: Telegram chat]"
r.font.name = "Times New Roman"
r.font.size = Pt(14)
r.font.bold = True
r.font.color.rgb = C_NAVY

# Screenshot 2: SOC Dashboard
dash_c2 = s12.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(5.15), Inches(3.58), Inches(4.35), Inches(1.59))
dash_c2.fill.solid()
dash_c2.fill.fore_color.rgb = RGBColor(0xFA, 0xFA, 0xFC)
dash_c2.line.color.rgb = C_CRIMSON
dash_c2.line.width = Pt(1.5)
dash_c2.line.dash_style = 2  # dashed

tb_d2 = s12.shapes.add_textbox(Inches(5.30), Inches(4.15), Inches(4.05), Inches(0.5))
tf = tb_d2.text_frame; tf.word_wrap = True
p = tf.paragraphs[0]
p.alignment = PP_ALIGN.CENTER
r = p.add_run()
r.text = "[ADD SCREENSHOT: SOC dashboard]"
r.font.name = "Times New Roman"
r.font.size = Pt(14)
r.font.bold = True
r.font.color.rgb = C_CRIMSON

print("Slide 12 Results (2/2) created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 13: Conclusion and Future Work
# ════════════════════════════════════════════════════════════════════════════
s13 = new_slide("Conclusion and Future Work", 13)

# Left Card: Conclusion
add_card(s13, Inches(0.5), Inches(1.22), Inches(4.35), Inches(3.95))
tb_c = s13.shapes.add_textbox(Inches(0.7), Inches(1.35), Inches(3.95), Inches(3.70))
tf = tb_c.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.text = "Conclusion"
p.font.name = "Times New Roman"
p.font.size = Pt(16)
p.font.bold = True
p.font.color.rgb = C_NAVY

p_body = tf.add_paragraph()
p_body.space_before = Pt(12)
p_body.line_spacing = 1.3
r_body = p_body.add_run()
r_body.text = (
    "We built an AI honeypot that does not just watch the scammer, it talks to them like a real victim. "
    "It chooses a persona by scam type, behaves like a human, extracts UPI IDs, bank details, QR data and links, "
    "saves them as structured JSON, blocks confirmed scammers automatically and shows everything on a SOC dashboard.\n\n"
    "By shifting cyber fraud defense from passive filtering to active adversary resource exhaustion, the honeypot "
    "imposes tangible financial and operational penalties on cybercrime syndicates at zero marginal infrastructure cost."
)
r_body.font.name = "Times New Roman"
r_body.font.size = Pt(13.5)
r_body.font.color.rgb = C_DARK

# Right Card: Future Work
add_card(s13, Inches(5.15), Inches(1.22), Inches(4.35), Inches(3.95))
tb_f = s13.shapes.add_textbox(Inches(5.35), Inches(1.35), Inches(3.95), Inches(3.70))
tf = tb_f.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.text = "Future Work"
p.font.name = "Times New Roman"
p.font.size = Pt(16)
p.font.bold = True
p.font.color.rgb = C_NAVY

future_items = [
    ("WhatsApp & SMS Channels", "Expand beyond Telegram into WhatsApp Business API and SMS smishing channels."),
    ("Multilingual Support", "Extend personas to support regional Indian languages including Hindi and Kannada."),
    ("Voice-Call Honeypot", "Integrate automated telephony IVR and speech synthesis to engage live voice scam calls."),
    ("NCRP / I4C Reporting", "Direct automated threat feed integration with National Cybercrime Reporting Portal."),
    ("Reinforcement Learning", "Train RL policies to dynamically maximize attacker stalling duration and turn count."),
    ("Authorized Field Testing", "Conduct controlled live testing against real scammers with institutional permissions.")
]
for ftitle, fdesc in future_items:
    p_fi = tf.add_paragraph()
    p_fi.space_before = Pt(6)
    r1 = p_fi.add_run()
    r1.text = f"• {ftitle}: "
    r1.font.name = "Times New Roman"
    r1.font.size = Pt(12)
    r1.font.bold = True
    r1.font.color.rgb = C_NAVY

    r2 = p_fi.add_run()
    r2.text = fdesc
    r2.font.name = "Times New Roman"
    r2.font.size = Pt(11.5)
    r2.font.color.rgb = C_DARK

print("Slide 13 Conclusion and Future Work created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 14: References (10 items, Phase 3 list + typo fixed + URLhaus + NPCI)
# ════════════════════════════════════════════════════════════════════════════
s14 = new_slide("References", 14)

add_card(s14, Inches(0.5), Inches(1.22), Inches(9.0), Inches(3.95))

references_list = [
    (1, "Mohammad, R., et al. (2022). Detecting Phishing Attacks Using Machine Learning. IEEE Access."),
    (2, "Chen, L., et al. (2023). Conversational AI for Social Engineering Detection. ACM Transactions on Cyber-Physical Systems."),
    (3, "Fan, Y., & Fernandez, E. (2021). Intelligent Honeypots for Cyber Defense. Computers & Security, Elsevier."),
    (4, "Sharma, A., et al. (2023). UPI Fraud Detection Using Data Mining and Transaction Graph Analysis. IEEE ICC."),
    (5, "Gupta, S., et al. (2024). Detection-Without-Extraction Approaches in Scam Analytics. Journal of Cybersecurity."),
    (6, "Zhang, H., et al. (2024). LLM-Based Chatbots for Cybersecurity Applications. IEEE S&P Workshops."),
    (7, "LangChain / LangGraph Documentation — https://langchain-ai.github.io/langgraph/"),
    (8, "Groq Developer Documentation & LPU Architecture — https://console.groq.com/docs"),
    (9, "URLhaus (abuse.ch) Threat Intelligence API Documentation — https://urlhaus.abuse.ch/api/"),
    (10, "NPCI Universal UPI Linking Specifications & Dynamic QR Code Standards, National Payments Corporation of India.")
]

y_r = Inches(1.32)
gap_r = Inches(0.38)

for rnum, rtext in references_list:
    add_badge(s14, Inches(0.7), y_r, size=0.28, text=str(rnum), fill=C_NAVY, font_size=9)
    tb = s14.shapes.add_textbox(Inches(1.08), y_r - Inches(0.04), Inches(8.2), Inches(0.34))
    tf = tb.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    p = tf.paragraphs[0]
    p.text = rtext
    p.font.name = "Times New Roman"
    p.font.size = Pt(11.5)
    p.font.color.rgb = C_DARK
    y_r += gap_r

print("Slide 14 References created.")

# ════════════════════════════════════════════════════════════════════════════
# SLIDE 15: Thank You (Keep template slide formatting)
# ════════════════════════════════════════════════════════════════════════════
s15 = prs.slides.add_slide(blank_layout)

# Centered college branding at top
tb_col = s15.shapes.add_textbox(Inches(0.5), Inches(0.8), Inches(9.0), Inches(0.6))
tf = tb_col.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p = tf.paragraphs[0]
p.alignment = PP_ALIGN.CENTER
r = p.add_run()
r.text = "GLOBAL ACADEMY OF TECHNOLOGY\nDepartment of Artificial Intelligence & Data Science"
r.font.name = "Times New Roman"
r.font.size = Pt(14)
r.font.bold = True
r.font.color.rgb = C_NAVY

# Centered Thank You card
add_card(s15, Inches(1.5), Inches(1.8), Inches(7.0), Inches(2.6), fill=C_WHITE, border=C_BORDER)

tb_ty = s15.shapes.add_textbox(Inches(1.8), Inches(2.2), Inches(6.4), Inches(1.8))
tf = tb_ty.text_frame; tf.word_wrap = True; tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
p_ty = tf.paragraphs[0]
p_ty.alignment = PP_ALIGN.CENTER
r_ty = p_ty.add_run()
r_ty.text = "THANK YOU\n"
r_ty.font.name = "Times New Roman"
r_ty.font.size = Pt(36)
r_ty.font.bold = True
r_ty.font.color.rgb = C_CRIMSON

p_q = tf.add_paragraph()
p_q.alignment = PP_ALIGN.CENTER
p_q.space_before = Pt(8)
r_q = p_q.add_run()
r_q.text = "Questions & Discussion"
r_q.font.name = "Times New Roman"
r_q.font.size = Pt(18)
r_q.font.bold = True
r_q.font.color.rgb = C_NAVY

p_info = tf.add_paragraph()
p_info.alignment = PP_ALIGN.CENTER
p_info.space_before = Pt(6)
r_info = p_info.add_run()
r_info.text = "Major Project Batch ADS23706 | June 2026"
r_info.font.name = "Times New Roman"
r_info.font.size = Pt(12)
r_info.font.color.rgb = C_SLATE

print("Slide 15 Thank You created.")

# Now remove the old Slide 3 (which was the original template's Thank You placeholder)
# Because we created slides in order: Slide 1 (title), Slide 2 (contents), Slide 3 (old thank you), Slide 4..15 (new slides)
# We remove the old slide 3 at index 2:
xml_slides = prs.slides._sldIdLst
xml_slides.remove(xml_slides[2])
print("Removed old template slide 3 placeholder.")

# Save presentation
prs.save(OUTPUT_PATH)
print(f"[SUCCESS] Successfully built {OUTPUT_PATH} ({len(prs.slides)} slides)!")
