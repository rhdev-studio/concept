import { card, stack, arrangeCards } from './cards.ts'
import { paperColors } from './colors.ts'
import { symbolStyle, symbols, type SymbolKind } from './flowchart.ts'
import {
  make,
  page,
  mindMap,
  field,
  table,
  connect,
  stroke,
  documentOf,
  hues,
  type Item,
  type Template,
  type Page,
} from './model.ts'

export const text = (
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  font = 18,
  weight = 500,
  align = 'left',
) => make('text', x, y, w, h, label, { fill: 'none', color: 'none', font, weight, align })
export const frame = (x: number, y: number, w: number, h: number, label: string) =>
  make('frame', x, y, w, h, label, {
    fill: '#e2e8f0',
    color: 'none',
    radius: 10,
    font: 14,
    weight: 600,
    align: 'left',
  })
export const sticky = (x: number, y: number, label: string, i = 5) =>
  make('note', x, y, 188, 180, label, {
    fill: paperColors[[4, 2, 7, 5, 3, 0][i % 6]][1],
    color: 'none',
    align: 'left',
    font: 17,
    radius: 2,
  })
const block = (x: number, y: number, label: string, i = 3, w = 168, h = 64) =>
  make('rounded', x, y, w, h, label, {
    color: hues[i][0],
    fill: hues[i][1],
    weight: 600,
    radius: 12,
  })
const link = (a: Item, b: Item, label = '', route = 'Elbow') => connect(a, b, { label, route })
function brainstorm() {
  return page(
    'Brainstorm',
    mindMap(
      'E-Commerce\nPlatform',
      [
        ['Product catalog', 'Categories', 'Search & filters', 'Product details'],
        ['User accounts', 'Sign up & login', 'Profile settings', 'Address book'],
        ['Shopping cart', 'Add to cart', 'Update quantity', 'Promo codes'],
        ['Orders', 'Order history', 'Order tracking', 'Returns & refunds'],
        ['Checkout', 'Shipping options', 'Payment methods', 'Order review'],
        ['Analytics', 'Sales overview', 'Customer insights', 'Inventory reports'],
      ],
      ['bag', 'box', 'user', 'cart', 'package', 'card', 'chart'],
    ),
  )
}
function flow() {
  const f = frame(-28, -54, 670, 432, 'Authentication'),
    g = frame(688, -54, 256, 432, 'Checkout')
  const a = block(0, 158, 'Open store', 3, 126),
    b = block(182, 130, 'Signed in?', 5, 150, 120),
    c = block(408, 0, 'Sign in', 0),
    d = block(408, 158, 'Browse products', 3),
    e = block(408, 286, 'Review cart', 3),
    h = block(732, 286, 'Shipping details', 1),
    j = block(732, 158, 'Payment', 1),
    k = block(732, 0, 'Order confirmed', 2)
  b.kind = 'diamond'
  a.radius = k.radius = 32
  return page('User Flow', [
    f,
    g,
    a,
    b,
    c,
    d,
    e,
    h,
    j,
    k,
    link(a, b),
    connect(b, c, {
      label: 'No',
      a: { id: b.id, side: 'top', x: 0, y: 0 },
      b: { id: c.id, side: 'left', x: 0, y: 0 },
    }),
    link(b, d, 'Yes'),
    link(c, d),
    link(d, e),
    link(e, h),
    link(h, j),
    link(j, k),
  ])
}
function database() {
  const pk = () => field('id', 'UUID', { pk: true }),
    fk = (key: string) => field(key + '_id', 'UUID', { fk: true }),
    money = (s: string) => field(s, 'DECIMAL'),
    created = () => field('created_at', 'TIMESTAMP')
  const users = table('Users', 0, 26, [
    pk(),
    field('email', 'VARCHAR', { unique: true }),
    field('name', 'VARCHAR'),
    created(),
  ])
  const products = table(
    'Products',
    774,
    332,
    [
      pk(),
      field('sku', 'VARCHAR', { unique: true }),
      field('name', 'VARCHAR'),
      money('price'),
      field('stock', 'INTEGER'),
    ],
    '#d18735',
  )
  const orders = table(
    'Orders',
    387,
    26,
    [pk(), fk('user'), field('status', 'VARCHAR'), money('total'), created()],
    '#8962dc',
  )
  const lines = table(
    'Order Items',
    774,
    26,
    [pk(), fk('order'), fk('product'), field('quantity', 'INTEGER'), money('unit_price')],
    '#da6295',
  )
  const payments = table(
    'Payments',
    387,
    332,
    [pk(), fk('order'), money('amount'), field('method', 'VARCHAR'), created()],
    '#1a9b80',
  )
  const rel = (a: Item, b: Item, n: string) =>
    connect(a, b, { arrow: 'One to many', color: '#7485a1' }, 'id', n + '_id')
  return page('Database ERD', [
    frame(-22, -20, 296, 262, 'Customers'),
    frame(365, -20, 296, 278, 'Orders'),
    frame(365, 300, 296, 268, 'Payments'),
    frame(752, -20, 296, 588, 'Products & items'),
    users,
    orders,
    products,
    lines,
    payments,
    rel(users, orders, 'user'),
    rel(orders, lines, 'order'),
    connect(orders, payments, {
      arrow: 'One to many',
      b: { id: payments.id, y: 0, x: 0, side: 'top', field: payments.fields[1].id },
      a: { id: orders.id, y: 0, x: 0, side: 'bottom', field: orders.fields[0].id },
    }),
    connect(products, lines, {
      arrow: 'One to many',
      a: { id: products.id, y: 0, x: 0, side: 'top', field: products.fields[0].id },
      b: { id: lines.id, y: 0, x: 0, side: 'bottom', field: lines.fields[2].id },
    }),
  ])
}
function architecture() {
  const [web, mobile, api, auth, shop, order, db, files] = [
    'Web client',
    'Mobile app',
    'API gateway',
    'Auth service',
    'Catalog service',
    'Order service',
    'PostgreSQL',
    'Object storage',
  ].map((s, i) =>
    block(
      [0, 0, 276, 560, 560, 560, 854, 854][i],
      [64, 264, 164, 0, 328, 164, 64, 264][i],
      s,
      [3, 3, 0, 1, 1, 1, 2, 2][i],
    ),
  )
  return page('System Architecture', [
    frame(-30, -50, 228, 486, 'Clients'),
    frame(530, -50, 228, 486, 'Application services'),
    frame(824, -50, 228, 486, 'Data layer'),
    web,
    mobile,
    api,
    auth,
    shop,
    order,
    db,
    files,
    ...[
      [web, api],
      [mobile, api],
      [api, auth],
      [api, shop],
      [api, order],
      [auth, db],
      [order, db],
      [shop, files],
    ].map(([a, b]) =>
      connect(a, b, {
        route: 'Curve',
        a: { id: a.id, x: a.x + a.w, y: a.y + a.h / 2, side: 'right' },
        b: { id: b.id, x: b.x, y: b.y + b.h / 2, side: 'left' },
      }),
    ),
  ])
}
function wireframe() {
  const gray = (x: number, y: number, w: number, h: number, label = '', solid = false) =>
    make('rounded', x, y, w, h, label, {
      radius: 5,
      sw: 1,
      fill: solid ? '#404959' : '#e6e9ef',
      ink: solid ? '#ffffff' : '#596477',
      color: solid ? '#404959' : '#d2d7e0',
      font: 14,
    })
  const list: Item[] = []
  for (const [i, s] of ['Store dashboard', 'Product details'].entries()) {
    const x = i * 544
    list.push(
      { ...frame(x, -24, 496, 449, s), fill: '#ffffff' },
      gray(
        x + 20,
        26,
        456,
        42,
        i
          ? 'Collection       /       Home       /       Lighting'
          : 'Overview         Orders         Catalog         Settings',
      ),
    )
    if (!i) {
      list.push(text(22, 78, 236, 56, 'Sales overview', 22, 600))
      ;['$24,390\nRevenue', '1,048\nOrders', '4.8%\nConversion'].forEach((t, j) =>
        list.push(gray(20 + j * 156, 142, 144, 74, t)),
      )
      for (let i = 0; i < 12; i++) {
        const h = [50, 76, 40, 64, 100, 95, 114, 72, 87, 106, 126, 148][i]
        list.push(gray(26 + i * 38, 400 - h, 26, h))
      }
    } else {
      list.push(
        gray(x + 20, 96, 222, 220, 'Product photo'),
        text(x + 262, 88, 212, 54, 'Table lamp', 23, 600),
        text(x + 262, 140, 190, 36, '$89.00'),
        gray(x + 262, 200, 206, 10),
        gray(x + 262, 224, 178, 10),
        gray(x + 262, 248, 150, 10),
        gray(x + 262, 352, 206, 44, 'Add to cart', true),
      )
      for (let j = 0; j < 3; j++) list.push(gray(x + 20 + 76 * j, 332, 68, 64))
    }
  }
  return page('Wireframe', list, 'Blank')
}
function sketch() {
  const paths: Item[] = []
  function ink(p: number[][], color = '#414d67', sw = 1) {
    paths.push(stroke(p, { color, sw, smooth: 0.6 }))
  }
  ink([
    [12, 98],
    [25, 36],
    [43, 34],
    [283, 31],
    [305, 30],
    [304, 54],
    [306, 262],
    [303, 376],
    [303, 390],
    [275, 391],
    [39, 393],
    [9, 393],
    [10, 371],
    [13, 96],
  ])
  ink([
    [20, 82],
    [102, 80],
    [294, 82],
  ])
  ink(
    [
      [46, 57],
      [46, 54],
      [58, 54],
      [102, 55],
      [130, 55],
    ],
    '#5678e7',
    7,
  )
  ink([
    [47, 110],
    [249, 108],
    [262, 108],
    [263, 121],
    [263, 226],
    [263, 238],
    [251, 239],
    [61, 240],
    [45, 240],
    [46, 228],
    [47, 110],
  ])
  ink([
    [46, 229],
    [114, 166],
    [163, 205],
    [193, 184],
    [260, 229],
  ])
  ink([
    [46, 280],
    [178, 278],
    [242, 277],
  ])
  ink([
    [46, 298],
    [166, 297],
  ])
  ink(
    [
      [326, 176],
      [398, 125],
      [469, 128],
      [529, 140],
    ],
    '#5276df',
    4,
  )
  ink(
    [
      [348, 140],
      [325, 177],
      [325, 177],
      [374, 174],
    ],
    '#5276df',
    4,
  )
  ink(
    [
      [23, -5],
      [222, -10],
      [306, -5],
    ],
    '#e4c358',
    5,
  )
  return page('Sketchbook', [
    text(13, -62, 440, 52, 'Product card ideas', 28, 650),
    block(44, 326, 'Add to cart', 3, 222, 42),
    ...paths,
    make('ellipse', 190, 129, 28, 28, '', { fill: '#ffe095', color: '#e0a845' }),
    { ...sticky(552, 54, 'Try a larger image with swipe gestures', 5), r: 4, w: 212, h: 162 },
    { ...sticky(442, 274, 'Show stock status near the button', 2), r: -4, w: 212, h: 152 },
    text(397, 46, 210, 52, 'Gallery', 20, 600),
  ])
}
export const sample = () =>
  documentOf(
    'E-Commerce Platform',
    [brainstorm(), flow(), database(), architecture(), wireframe(), sketch()],
    'Product Design',
  )
function board(name: string, labels: string[], cols = 3) {
  const list: Item[] = [text(0, -88, 880, 48, name, 29, 650)]
  labels.forEach((v, i) => {
    const [s, ...notes] = v.split('|'),
      x = (i % cols) * 254,
      y = Math.floor(i / cols) * 314
    list.push(frame(x, y, 230, 268, s))
    notes.forEach((n, j) => list.push({ ...sticky(x + 15, y + 48 + j * 104, n, i), w: 200, h: 92, font: 16 }))
  })
  return page(name, list)
}
export function gallery(
  measure: (s: string, size: number, weight: number) => number = (s, size) => s.length * size * 0.54,
): Template[] {
  const result: Template[] = []
  let cat = 'Brainstorming'
  function add(name: string, desc: string, p: Page | Page[]) {
    result.push({ name, cat, desc, pages: Array.isArray(p) ? p : [p] })
  }
  add('Mind map', 'Explore a central idea in six branches.', brainstorm())
  add(
    'Affinity diagram',
    'Group related observations into themes.',
    board('Research themes', [
      'Navigation|Unclear categories|Too many filters',
      'Trust|Reviews feel helpful|Unclear return policy',
      'Speed|Slow search|Repeat checkout',
    ]),
  )
  add(
    'Idea board',
    'Capture and assess early product ideas.',
    board('Idea board', ['Explore|Visual search', 'Prototype|Quick add', 'Test|One-tap reorder']),
  )
  cat = 'UI/UX design'
  add(
    'Empathy map',
    'Map what a customer says, thinks, does and feels.',
    board(
      'First-time shopper',
      [
        'Says|“Can I return it?”',
        'Thinks|Is this a fair price?',
        'Does|Compares other stores',
        'Feels|Unsure of the fit',
      ],
      2,
    ),
  )
  add(
    'Customer journey map',
    'Trace customer needs across five stages.',
    board(
      'Customer journey',
      [
        'Discover|Find a useful gift|Social referral',
        'Compare|Choose a size|Missing reviews',
        'Buy|Use a discount|Checkout form',
        'Receive|Track shipment|Delivery updates',
        'Return|Buy again|Saved address',
      ],
      5,
    ),
  )
  add('User flow', 'Diagram sign-in and checkout decisions.', flow())
  add(
    'Sitemap',
    'Organize a storefront into pages.',
    tree('Home', [
      ['Shop', 'Categories', 'Collections'],
      ['My account', 'Orders', 'Addresses'],
      ['Help', 'Shipping', 'Returns'],
    ]),
  )
  add(
    'Information architecture',
    'Group and label content hierarchies.',
    tree('Workspace', [
      ['Library', 'Recents', 'Favorites'],
      ['Editor', 'Pages', 'Tools'],
      ['Preferences', 'Appearance', 'Storage'],
    ]),
  )
  add('Low-fidelity wireframe', 'Plan a dashboard and a product page.', wireframe())
  cat = 'Software engineering'
  add('Entity relationship diagram', 'Five linked tables with keys and data types.', database())
  add('System architecture', 'Connect clients, services and storage.', architecture())
  const classes = [
    'Customer\nid: UUID\nemail: String\n\nplaceOrder()',
    'Order\nid: UUID\ntotal: Decimal\n\ncheckout()',
    'Product\nsku: String\nprice: Decimal\n\ninStock()',
  ].map((s, i) => block(i * 326, 0, s, i, 210, 168))
  add(
    'UML class diagram',
    'Describe classes, properties and methods.',
    page('UML classes', [
      ...classes,
      link(classes[0], classes[1], 'places'),
      link(classes[1], classes[2], 'contains'),
    ]),
  )
  const step = (kind: SymbolKind, x: number, y: number, label: string) => {
    const { w, h } = symbols[kind]
    return make(kind, x - w / 2, y - h / 2, w, h, label, symbolStyle(kind))
  }
  const request = step('terminator', 0, 0, 'Request')
  const review = step('process', 240, 0, 'Review')
  const approve = step('decision', 480, 0, 'Approved?')
  const publish = step('terminator', 720, 0, 'Publish')
  const revise = step('documentShape', 480, 210, 'Revise')
  add(
    'Process flowchart',
    'Model a review and approval loop.',
    page('Process', [
      request,
      review,
      approve,
      publish,
      revise,
      link(request, review),
      link(review, approve),
      link(approve, publish, 'Yes'),
      link(approve, revise, 'No'),
      connect(revise, review, {
        a: { id: revise.id, side: 'left', x: revise.x, y: 210 },
        b: { id: review.id, side: 'bottom', x: 240, y: review.y + review.h },
      }),
    ]),
  )
  cat = 'Business'
  add(
    'SWOT analysis',
    'Compare internal and external factors.',
    board(
      'SWOT analysis',
      [
        'Strengths|Direct customer access',
        'Weaknesses|Limited reach',
        'Opportunities|New markets',
        'Threats|Rising costs',
      ],
      2,
    ),
  )
  add(
    'Business model canvas',
    'Describe nine parts of a business model.',
    board('Business model', [
      'Partners|Suppliers',
      'Activities|Fulfillment',
      'Resources|Inventory',
      'Value proposition|Local delivery',
      'Relationships|Personal support',
      'Channels|Online store',
      'Segments|Local shoppers',
      'Cost structure|Logistics',
      'Revenue streams|Product sales',
    ]),
  )
  const todo = stack(0, 0, 'Backlog'),
    doing = stack(288, 0, 'In progress'),
    done = stack(576, 0, 'Done')
  const task = (s: Item, title: string, tone: string, description: string, ...labels: string[]) => ({
    ...card(0, 0, title, tone, description, labels),
    stackId: s.id,
  })
  const sprint = page(
    'Product sprint',
    arrangeCards(
      [
        text(0, -68, 800, 40, 'Product sprint', 27, 650),
        todo,
        doing,
        done,
        task(
          todo,
          'Audit checkout',
          'Amber',
          'Find where first-time shoppers leave the payment flow.',
          'Research',
          'Checkout',
        ),
        task(
          todo,
          'Search suggestions',
          'Violet',
          'Try recent searches and popular categories.',
          'Exploration',
        ),
        task(todo, 'Empty cart copy', 'Slate', '', 'Content'),
        task(
          doing,
          'Design filters',
          'Blue',
          'Let shoppers combine size, price and availability.',
          'Design',
          'Catalog',
        ),
        task(doing, 'Guest checkout', 'Cyan', 'Test the new flow with five shoppers.', 'Testing'),
        task(
          done,
          'Map user flow',
          'Green',
          'Trace the path from discovery to order confirmation.',
          'Design',
        ),
        task(done, 'Review error states', 'Green', '', 'Checkout'),
      ],
      measure,
    ),
  )
  add('Kanban board', 'Organize cards in three draggable stacks.', sprint)
  add(
    'Project roadmap',
    'Plan releases across four quarters.',
    board('Roadmap', ['Q1|Discovery', 'Q2|Prototype', 'Q3|Beta', 'Q4|Launch'], 4),
  )
  cat = 'Visual notes'
  add('Blank sketchbook', 'An open canvas for freehand drawing.', page('Sketchbook', [], 'Blank'))
  add(
    'Meeting notes',
    'Capture discussion, decisions and actions.',
    board('Meeting notes', [
      'Agenda|Team updates',
      'Decisions|Prioritize onboarding',
      'Actions|Schedule interviews',
    ]),
  )
  add(
    'Research board',
    'Collect evidence and identify questions.',
    board('Research board', [
      'Questions|Who needs this?',
      'Evidence|Interview notes',
      'Insights|Common pain points',
    ]),
  )
  cat = 'Documents'
  add('E-Commerce Platform', 'Six pages from discovery through delivery.', sample().pages)
  return result
}
function tree(name: string, branches: string[][]) {
  const nodes = mindMap(name, branches)
  nodes[0].layout = 'Org chart'
  return page(name, layout(nodes, nodes[0].id))
}
import { layout } from './model.ts'
