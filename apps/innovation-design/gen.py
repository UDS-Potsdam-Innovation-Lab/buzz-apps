import html
C = dict(
 title="German UDS Innovation GmbH",
 h1="Digital Innovation Ecosystem",
 sub="Our integrated ecosystem connects academic excellence with entrepreneurial practice through strategic investments and services.",
 cta="Explore Investment Options",
 quote="Transforming university research into marketable digital products and business models through our vertical participation structure.",
 nav=["Ecosystem","Business Model","Invest","Contact"],
 cards=[("1","Investments","Strategic development of companies in collaboration with the German University of Digital Science"),
        ("2","Consulting and Services","IT, Marketing, Sales, Personnel and Project Development"),
        ("3","Innovation","Research to market transfer, Open source"),
        ("4","Planned Vertical Shareholding","Professor and Research Center involvement structure")],
 fin=[("Investment Requirements","Initial phase: Build administrative infrastructure. Further development: Finance new investments and verticals."),
      ("Income Sources","Dividends from investments. Consulting fees. Government grants for innovation projects."),
      ("Risk Management","Diversified portfolio across technology sectors. Transparent reporting to investors.")],
 contact_h="Interested in Investing?",
 contact_p="Contact us to learn more about German UDS Innovation GmbH and discover how you can be part of our digital innovation ecosystem.",
 addr="Marlene-Dietrich-Allee 14, 14482 Potsdam", mail="office@innovation.german-uds.de",
)
def body(c, v):
    e=html.escape
    cards="".join(f'<article class="card"><span class="num">{n}</span><h3>{e(t)}</h3><p>{e(d)}</p></article>' for n,t,d in c["cards"])
    fin="".join(f'<div class="fin"><h3>{e(t)}</h3><p>{e(d)}</p></div>' for t,d in c["fin"])
    nav="".join(f'<a href="#{n.split()[0].lower()}">{e(n)}</a>' for n in c["nav"])
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{v["name"]} – Vorschlag · {e(c["title"])}</title><style>{v["css"]}</style></head><body>
<div class="ribbon">Design-Vorschlag {v["id"]}: {v["name"]} – Platzhalter-Mockup, Inhalte unverändert</div>
<header><a class="logo" href="#">{v["logo"]}</a><nav>{nav}</nav></header>
<main><section class="hero"><p class="eyebrow">{e(c["title"])}</p><h1>{v["h1"]}</h1><p class="lead">{e(c["sub"])}</p><a class="btn" href="#invest">{e(c["cta"])} →</a></section>
<section id="ecosystem" class="quote"><blockquote>{e(c["quote"])}</blockquote></section>
<section id="business"><h2>Business Model</h2><div class="cards">{cards}</div></section>
<section id="invest"><h2>Financial Strategy</h2><div class="fins">{fin}</div></section>
<section id="contact" class="contact"><h2>{e(c["contact_h"])}</h2><p>{e(c["contact_p"])}</p><a class="btn" href="mailto:{c["mail"]}">{c["mail"]}</a><p class="addr">{e(c["addr"])}</p></section></main>
<footer>© German UDS Innovation GmbH · Imprint · Privacy</footer></body></html>'''
base='''*{box-sizing:border-box;margin:0}html{scroll-behavior:smooth}body{line-height:1.6}a{color:inherit}
.ribbon{font:12px/1 system-ui;text-align:center;padding:8px;background:#111;color:#fff}
header{display:flex;justify-content:space-between;align-items:center;padding:20px 5vw;position:sticky;top:0;z-index:5}
nav{display:flex;gap:28px;font-size:15px}nav a{text-decoration:none;padding:8px 0}nav a:focus-visible,.btn:focus-visible{outline:3px solid currentColor;outline-offset:3px}
section{padding:clamp(56px,9vw,120px) 5vw;max-width:1200px;margin:auto}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:24px}.fins{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:32px}
.btn{display:inline-block;text-decoration:none;padding:14px 26px;font-weight:600;margin-top:12px}
footer{padding:40px 5vw;font-size:14px;text-align:center}@media(max-width:640px){nav{gap:14px;font-size:13px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}'''
V=[]
V.append(dict(id="A",name="Editorial · Salbei & Papier",logo="Innovation<small> GmbH</small>",h1="Digital Innovation <em>Ecosystem</em>",css=base+'''
body{background:#f6f1e7;color:#1f2a24;font-family:Georgia,"Times New Roman",serif}
header{background:#f6f1e7ee;backdrop-filter:blur(8px);border-bottom:1px solid #d9d0bd}.logo{font-size:22px;text-decoration:none;font-weight:700}.logo small{font-weight:400;font-style:italic}
nav{font-family:system-ui,sans-serif}.hero{padding-top:clamp(70px,12vw,160px)}.eyebrow{font:600 13px system-ui;letter-spacing:.18em;text-transform:uppercase;color:#4d6b57}
h1{font-size:clamp(44px,8vw,104px);line-height:1;font-weight:400;margin:20px 0 28px;letter-spacing:-.02em}h1 em{color:#3f6a52}
.lead{font-size:clamp(19px,2.2vw,26px);max-width:640px;color:#44504a}.btn{background:#264a37;color:#f6f1e7;border-radius:2px;font-family:system-ui;margin-top:36px}.btn:hover{background:#1b3828}
.quote{border-top:1px solid #d9d0bd;border-bottom:1px solid #d9d0bd}blockquote{font-size:clamp(26px,4vw,48px);line-height:1.25;font-style:italic;max-width:900px}
h2{font-size:clamp(32px,4vw,52px);font-weight:400;margin-bottom:40px}.card{background:#fffdf8;border:1px solid #d9d0bd;padding:28px}.num{font:italic 44px Georgia;color:#3f6a52}.card h3,.fin h3{font-size:22px;margin:10px 0 8px}.card p,.fin p{font-family:system-ui;font-size:16px;color:#44504a}
.fin{border-top:2px solid #264a37;padding-top:16px}.contact{text-align:center}.contact p{max-width:620px;margin:0 auto 12px;font-size:20px}.addr{font:15px system-ui!important;color:#6a746d}footer{color:#6a746d;font-family:system-ui}'''))
V.append(dict(id="B",name="Venture · Graphit & Mint",logo="◢ INNOVATION/",h1="Digital Innovation Ecosystem",css=base+'''
body{background:#0e1111;color:#e7ecea;font-family:Inter,system-ui,-apple-system,sans-serif}.ribbon{background:#2de2a6;color:#06241a}
header{background:#0e1111dd;backdrop-filter:blur(10px);border-bottom:1px solid #222a28}.logo{font:700 15px ui-monospace,monospace;letter-spacing:.08em;text-decoration:none;color:#2de2a6}nav{font:13px ui-monospace,monospace;text-transform:uppercase;letter-spacing:.08em}
.hero{padding-top:clamp(70px,10vw,140px);background:radial-gradient(600px 300px at 80% 0,#2de2a622,transparent)}.eyebrow{font:13px ui-monospace,monospace;color:#2de2a6;text-transform:uppercase;letter-spacing:.14em}
h1{font-size:clamp(42px,7vw,92px);line-height:1.02;font-weight:800;margin:18px 0 24px;letter-spacing:-.035em;max-width:900px}.lead{max-width:600px;font-size:20px;color:#9aa6a2}
.btn{background:#2de2a6;color:#06241a;border-radius:8px;margin-top:32px}.btn:hover{background:#6af0c4}.quote{border-block:1px solid #222a28}blockquote{font-size:clamp(22px,3vw,36px);line-height:1.3;max-width:880px;border-left:3px solid #2de2a6;padding-left:28px}
h2{font:13px ui-monospace,monospace;text-transform:uppercase;letter-spacing:.16em;color:#2de2a6;margin-bottom:36px}.cards{gap:1px;background:#222a28;border:1px solid #222a28}.card{background:#131818;padding:32px 26px}.num{font:14px ui-monospace,monospace;color:#2de2a6}
.card h3,.fin h3{font-size:20px;margin:14px 0 8px}.card p,.fin p{color:#9aa6a2}.fin{border:1px solid #222a28;border-radius:10px;padding:24px;background:#131818}.contact h2{font:800 clamp(32px,5vw,60px) Inter,system-ui;text-transform:none;letter-spacing:-.02em;color:#e7ecea}.contact p{max-width:640px;color:#9aa6a2;margin-bottom:10px}footer{color:#5d6a66}'''))
V.append(dict(id="C",name="Swiss · Weiß & Koralle",logo="innovation<b>.</b>",h1="Digital Innovation Ecosystem",css=base+'''
body{background:#fff;color:#111;font-family:"Helvetica Neue",Arial,sans-serif}header{background:#fff;border-bottom:2px solid #111}.logo{font-weight:800;font-size:22px;text-decoration:none;letter-spacing:-.03em}.logo b{color:#ff4b3a}
nav{font-weight:600}nav a:hover{color:#ff4b3a}.hero{padding-top:clamp(60px,9vw,120px)}.eyebrow{font-weight:700;font-size:14px;color:#ff4b3a;text-transform:uppercase;letter-spacing:.1em}
h1{font-size:clamp(52px,11vw,160px);line-height:.92;font-weight:800;letter-spacing:-.05em;margin:16px 0 32px}.lead{font-size:clamp(18px,2vw,24px);max-width:600px}.btn{background:#111;color:#fff;border-radius:0;margin-top:32px}.btn:hover{background:#ff4b3a}
.quote{background:#ff4b3a;color:#fff;max-width:none}blockquote{font-size:clamp(26px,4vw,52px);font-weight:700;line-height:1.1;letter-spacing:-.025em;max-width:1100px;margin:auto}.quote{max-width:none;padding-inline:max(5vw,calc((100vw - 1200px)/2 + 5vw))}
h2{font-size:clamp(36px,5vw,72px);font-weight:800;letter-spacing:-.04em;margin-bottom:44px}.cards{gap:0;border-top:2px solid #111}.card{padding:28px 24px 32px 0;border-bottom:1px solid #ddd}.num{font-size:72px;font-weight:800;line-height:1;color:#ff4b3a;letter-spacing:-.05em}
.card h3,.fin h3{font-size:22px;margin:14px 0 8px}.fin{border-top:2px solid #111;padding-top:16px}.contact{border-top:2px solid #111}.contact p{max-width:640px;margin-bottom:10px}footer{border-top:1px solid #ddd;color:#666}'''))
V.append(dict(id="D",name="Soft Tech · Violett-Verlauf",logo="✦ Innovation",h1="Digital Innovation Ecosystem",css=base+'''
body{background:linear-gradient(180deg,#f4f1ff 0,#eef8ff 55%,#fff 100%);color:#1c1b33;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
header{margin:14px auto;width:min(1100px,92vw);padding:12px 24px;background:#ffffffb8;backdrop-filter:blur(14px);border:1px solid #e3def8;border-radius:999px}.logo{font-weight:700;text-decoration:none;color:#5b3fd6}
.hero{text-align:center;padding-top:clamp(70px,11vw,150px)}.eyebrow{display:inline-block;background:#e9e3ff;color:#5b3fd6;padding:6px 16px;border-radius:99px;font-weight:600;font-size:14px}
h1{font-size:clamp(42px,7.5vw,92px);line-height:1.04;font-weight:800;margin:24px auto;letter-spacing:-.035em;max-width:900px;background:linear-gradient(90deg,#5b3fd6,#12a5c9);-webkit-background-clip:text;background-clip:text;color:transparent}
.lead{max-width:620px;margin:auto;font-size:20px;color:#4a4a6a}.btn{background:linear-gradient(90deg,#5b3fd6,#12a5c9);color:#fff;border-radius:99px;margin-top:34px;box-shadow:0 10px 30px #5b3fd644}.btn:hover{filter:brightness(1.08)}
blockquote{font-size:clamp(22px,3vw,34px);line-height:1.35;text-align:center;font-weight:600;max-width:860px;margin:auto}h2{font-size:clamp(30px,4vw,48px);font-weight:800;letter-spacing:-.02em;text-align:center;margin-bottom:40px}
.card,.fin{background:#fff;border:1px solid #e3def8;border-radius:24px;padding:28px;box-shadow:0 12px 40px #5b3fd610}.num{display:grid;place-items:center;width:44px;height:44px;border-radius:14px;background:linear-gradient(135deg,#5b3fd6,#12a5c9);color:#fff;font-weight:700}
.card h3,.fin h3{font-size:20px;margin:16px 0 8px}.card p,.fin p{color:#4a4a6a}.contact{text-align:center}.contact p{max-width:600px;margin:0 auto 10px}footer{color:#77779a}'''))
for v in V:
    open(f'vorschlag-{v["id"].lower()}.html','w').write(body(C,v))
open('index.html','w').write('<!doctype html><meta charset=utf-8><title>Design-Vorschläge</title><body style="font:18px system-ui;max-width:640px;margin:60px auto;padding:0 20px"><h1>Design-Vorschläge Innovation-Website</h1><ul>'+''.join(f'<li><a href="vorschlag-{v["id"].lower()}.html">{v["id"]}: {v["name"]}</a></li>' for v in V)+'</ul>')
