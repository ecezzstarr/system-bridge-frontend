"""Build the versioned regional kit. Requires reportlab, Poppler and ImageMagick.
Run from the repository root with --cover pointing to the approved Paystack poster.
"""
import argparse
import csv
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
from xml.sax.saxutils import escape
from reportlab.lib.colors import HexColor, white
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph, SimpleDocTemplate
from reportlab.lib.styles import ParagraphStyle

parser = argparse.ArgumentParser()
parser.add_argument('--cover', required=True, type=Path)
args = parser.parse_args()
out = Path('private/regional-standard-kit')
out.mkdir(parents=True, exist_ok=True)
content = json.loads(Path('scripts/regional-standard-kit-content.json').read_text())
cards = content['cards']
font_dir = Path(os.environ.get('KIT_FONT_DIR', '/usr/share/fonts/truetype/dejavu'))
for name, file in [('Body','DejaVuSans.ttf'), ('Strong','DejaVuSans-Bold.ttf'), ('Display','DejaVuSerif-Bold.ttf')]:
    pdfmetrics.registerFont(TTFont(name, str(font_dir / file)))
green, dark, ivory, gold, muted = map(HexColor, ['#15382c','#112b21','#fbf7ed','#c7a468','#4c6156'])
site = 'https://weavingsystem.online'
styles = {
    'eyebrow': ParagraphStyle('Eyebrow', fontName='Strong', fontSize=10, leading=14, textColor=green, spaceAfter=9),
    'title': ParagraphStyle('Title', fontName='Display', fontSize=28, leading=34, textColor=dark, spaceAfter=15),
    'intro': ParagraphStyle('Intro', fontName='Body', fontSize=12, leading=19, textColor=muted, spaceAfter=20),
    'heading': ParagraphStyle('Heading', fontName='Strong', fontSize=14, leading=20, textColor=green, spaceBefore=11, spaceAfter=5, keepWithNext=True),
    'body': ParagraphStyle('Body', fontName='Body', fontSize=10.5, leading=17, textColor=dark, spaceAfter=9),
}
def para(text, style):
    return Paragraph(escape(text), styles[style])

def footer(c, doc):
    w, _ = doc.pagesize
    c.setStrokeColor(gold); c.line(48, 53, w-48, 53)
    c.setFont('Body', 9); c.setFillColor(muted)
    c.drawString(48, 36, 'Weave of Presence Ltd  /  Standard File Folder')
    c.drawRightString(w-48, 36, str(doc.page))

def document(name, title, intro, groups, internal=False):
    story = [para('REGIONAL OPERATIONS  /  STAFF USE' if internal else 'DREAM LOVELY  /  CLIENT GUIDE', 'eyebrow'), para(title,'title'), para(intro,'intro')]
    for heading, body in groups:
        story += [para(heading,'heading'), para(body,'body')]
    doc = SimpleDocTemplate(str(out/name), title=title, author='Weave of Presence Ltd',
                            pagesize=(595,842), leftMargin=48, rightMargin=48, topMargin=47, bottomMargin=67, invariant=1)
    doc.build(story, onFirstPage=footer, onLaterPages=footer)

def wrapped(c, text, font, size, color, x, top, width, leading):
    p=Paragraph(escape(text), ParagraphStyle('card',fontName=font,fontSize=size,leading=leading,textColor=color))
    _, h=p.wrap(width, 500)
    p.drawOn(c,x,top-h)
    return top-h

def poster(card, index, directory):
    # Designed as a readable 4:5 educational card. Render at double resolution.
    path=Path(directory)/f"{card['id']}.pdf"
    c=canvas.Canvas(str(path),pagesize=(540,675),invariant=1)
    c.setFillColor(ivory); c.rect(0,0,540,675,fill=1,stroke=0)
    c.setFillColor(green); c.rect(0,449,540,226,fill=1,stroke=0)
    c.setStrokeColor(gold); c.line(32,624,508,624)
    c.setFillColor(white); c.setFont('Strong',11); c.drawString(32,641,'WEAVE OF PRESENCE LTD')
    c.setFillColor(gold); c.drawRightString(508,641,f'STANDARD  /  {index:02d}')
    y=wrapped(c,card['headline'],'Display',31,white,32,600,470,35)
    y=wrapped(c,card['summary'],'Body',13,white,32,y-12,468,19)
    assert y>=461, (card['id'],y)
    y=421
    for idx,(heading,body) in enumerate(card['sections'],1):
        c.setFillColor(green); c.circle(44,y-9,12,fill=1,stroke=0)
        c.setFillColor(white); c.setFont('Strong',10); c.drawCentredString(44,y-13,str(idx))
        y=wrapped(c,heading,'Strong',15,dark,67,y,432,19)
        y=wrapped(c,body,'Body',13,muted,67,y-6,430,18)
        y-=20
        if idx<3:
            c.setStrokeColor(gold); c.line(67,y+7,505,y+7)
    assert y>=63,(card['id'],y)
    c.setFillColor(green); c.rect(0,0,540,63,fill=1,stroke=0)
    c.setFont('Strong',13); c.setFillColor(white)
    c.drawString(32,37,'Inspect before you buy')
    c.setFont('Body',10); c.drawString(32,20,'weavingsystem.online/file-folder-preview')
    c.showPage(); c.save()
    subprocess.run(['pdftoppm','-f','1','-l','1','-r','144','-png','-singlefile',str(path),str(out/card['id'])],check=True)

client_intro = 'For makers, traders, resellers and service businesses. Standard is a place to run the business you already own. You set the offer, approve its publication and decide what you can fulfil.'
client_groups = []
for card in cards:
    client_groups.append((card['headline'], card['summary']))
    for heading, body in card['sections']:
        client_groups.append((heading,body))
client_groups.extend([
    ('What is included, and what is optional?', 'Standard starts formation of the first Customer Door and required Door parts after verified purchase. Additional systems, materials and compatible speed boosts depend on your build. Prepaid Flame use is separate. A boost may shorten a digital build; it does not make inventory, create demand or set delivery times.'),
    ('If a customer pays you directly', 'Check the money in your own external account. Do not count that payment again as Weave Wallet funds. If a payment is missing, use the official support or review path and the payment reference.'),
    ('Three example launches', 'Maker: sell one zip tote to order; price your labour and post a realistic lead time. Reseller: start with one verified batch of packaged goods; price your landed cost and keep cash aside if some stock does not sell. Service business: offer a fixed repair or design package; state what is included, how many bookings you take and what counts as complete.'),
    ('An illustrative budget, not a forecast', 'At ₦12,000 per bag, with ₦8,500 in materials and labour and ₦500 for packing and fees, one paid bag leaves ₦3,000 before overhead. With 12 paid bags in month one and 20 in month two, sales contribute ₦96,000. Subtract two monthly budgets of ₦11,000 to get ₦74,000 before setup and tax. Then subtract the actual Folder amount and any one-time extras. Change every assumption for your own business.'),
    ('Review before paying', 'Inspect: '+site+'/file-folder-preview. Official Standard checkout: '+site+'/file-folder?tier=standard. Review '+site+'/terms, '+site+'/policies and '+site+'/privacy. Use '+site+'/support if a charge or promise does not match what checkout shows.'),
])
staff_groups = [
    ('Regional Manager · run the region', 'Choose a launch area and an offer the region can actually serve. Brief direct leads and Bridgers, verify handoffs and review proof of work. Leads retain delegation to their assistants. Confirm promotion, staffing and outlet availability before anyone promises them.'),
    ('Lead Distribution Manager · own the handoffs', 'Brief approved assistants with the offer, local coverage, price, fees and next action. Keep one named owner per lead. Coordinate assigned Bridgers and Agents through their existing work paths. Return incomplete work for correction.'),
    ('Assistant Distribution Manager · prepare and record', 'Use only your lead’s approved materials and assignments. Collect the business type, one offer, capacity, stock or available booking slots, and a consented follow-up channel. Record dates and status; do not collect funds or access another account.'),
    ('Hope Bridger · approved outreach', 'Use the official verified crossing when attribution applies. Never substitute a personal account or circulate wallet details. After the Client approves the exact offer and channel, share the live Customer Door and record the post link. Ask before marketing publicly or contacting new recipients on a Client’s behalf.'),
    ('Stability Agent · actual fulfilment', 'Before launch, confirm count, date, territory, delivery or pickup time, fees and return responsibility. Obtain outlet consent and log stock evidence. For every order confirm availability again, record delivery or pickup evidence and flag any shortage early.'),
    ('01 · Qualify and inspect', 'Ask what the Client sells today and why customers buy it. Pin down one launch offer, cost per unit or job, selling price, weekly capacity and constraints. Share the client-facing PDF or relevant card and open the official preview. Record a consented next step; no unsolicited bulk outreach.'),
    ('02 · Plan and purchase', 'Use the Standard planner to compare operating results and after-setup profit. For resale, separate sold stock costs from cash tied up in extra inventory. Show checkout in naira via Paystack and the written policies. Log purchase confirmation only from the official record, not a screenshot alone.'),
    ('03 · Launch the first offer', 'Confirm verified File Number, Client activation and commissioned Door. The Client approves product photos, price, scope, lead time and terms. Record the published offer link, assigned roles, permission to promote and how fulfilment is evidenced. No promise of immediate staffing or automatic publication.'),
    ('04 · Work the local market', 'Start with one customer channel and one genuinely available outlet, route or service area. A promotion plan defines date, channel, content owner, response owner and any cost. Record enquiries separately from paid orders. A post is not proof of traffic; an enquiry is not cash.'),
    ('05 · Fulfil and reconcile', 'Follow the existing order record with request, verified payment, fulfilment and settlement tracked separately. Check payout requests from the available Client balance through the official route. For an external payment to the Client, do not duplicate it in the Weave Wallet.'),
    ('06 · Expand where the evidence supports it', 'Review completed paid orders, unit margin after delivery and any charges, returns, repeat purchases, unresolved enquiries and stockouts. Add stock or outlets only when demand and capacity justify them. For services, increase bookings only after measuring completion time.'),
    ('When regional work must stop and escalate', 'The team can explain, plan, hand off, promote approved offers, check stock and follow up without daily Administrations intervention. It cannot bypass payment verification, File Number issuance, payout review, disputes, or authorization boundaries. Use the existing review paths. Do not ask for OTPs, PINs, passwords, wallet keys or full payment details. Do not promise a commission, territory, instant delivery or guaranteed sales.'),
    ('Evidence that moves a case forward', 'One consented lead reference; the next owner and date; the official preview or crossing link; verified purchase state; live offer link; approved campaign link; dated outlet/stock evidence; order or settlement reference; and a next action. Keep this in authorized records, not public captions.'),
]
document('client-guide.pdf','Run your business with Standard',client_intro,client_groups)
document('team-playbook.pdf','From first conversation to first sale',
         'A regional playbook for the Regional Manager, Lead Distribution Managers and their Assistants. Share only the separate Client pack with prospects.',
         staff_groups,True)
with tempfile.TemporaryDirectory() as d:
    for index, card in enumerate(cards,1):
        poster(card,index,d)
subprocess.run(['magick',str(args.cover),'-strip','-sampling-factor','4:4:4','-quality','84',str(out/'cover.jpg')],check=True)

(out/'outreach-scripts.txt').write_text('''WEAVE OF PRESENCE LTD | STAFF USE
Use approved channels and only where contact is welcome. Check every placeholder.
Share the separate Client pack, not this file.

FIRST CONVERSATION
Hi [name], I saw that you [make/sell/provide] [offer]. Weave Standard gives you a private place to manage one offer and a Customer Door people can visit. You can inspect it before deciding: https://weavingsystem.online/file-folder-preview. What is the one offer you would start with?

PLAN TOGETHER
How many can you fulfil each week? What does one unit or job cost you, and what do you charge? Let's check the margins and what it costs to get started before you pay anything. The final naira amount is shown on official Paystack checkout.

CLIENT APPROVAL
Please confirm this exact listing, price, lead time and return terms. If you'd like Hope to promote it, confirm the channels and any costs. We won't promise views, sales, or outlets we haven't confirmed.

AGENT OR OUTLET HANDOFF
Can you confirm [product / quantity] available on [date], the participating outlet or route, lead time, fees and returns contact? Do not advertise pickup or delivery until this is checked.

AFTER CHECKOUT
When Weave verifies the purchase and issues your File Number, finish Client registration or attach the Folder to your account. Wait for the Customer Door to be commissioned, review the first offer, then share its live link.

AFTER A SALE
A customer request is not a confirmed payment. Check the settled order and available balance in the Client wallet. Paystack on the Standard checkout buys the Folder; withdrawals are a separate reviewed request.
''',encoding='utf8')
sheet=(
('Field','Your value or note'),
('Offer and business type',''),
('Weekly capacity or available stock',''),
('Price per item or job in naira',''),
('Direct cost per item or job in naira',''),
('Delivery and per-sale fees in naira',''),
('Expected paid completions month 1',''),
('Expected paid completions month 2',''),
('Monthly overhead and prepaid Flame budget in naira',''),
('Final Folder checkout amount in naira',''),
('Optional one-time materials or boost budget in naira',''),
('Cash held for unsold stock or returns in naira',''),
('Confirmed outlet or service area and date',''),
('Next step and role responsible',''),
)
with (out/'business-worksheet.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(sheet)
public=['cover.jpg',*(c['id']+'.png' for c in cards),'client-guide.pdf','business-worksheet.csv']
def pack(name, files):
    with ZipFile(out/name,'w',ZIP_DEFLATED,compresslevel=9) as z:
        for filename in files:
            meta=ZipInfo(filename,(2026,12,8,0,0,0))
            meta.compress_type=ZIP_DEFLATED
            z.writestr(meta,(out/filename).read_bytes())
pack('client-collection.zip',public)
pack('team-tools.zip',['team-playbook.pdf','outreach-scripts.txt','business-worksheet.csv'])
