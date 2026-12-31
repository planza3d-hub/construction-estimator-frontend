// Short answers to what people ask most. Every step names what stands on the
// screen: change them together with the screen.

export type Topic = "start" | "plans" | "design" | "cost" | "site" | "share" | "account";

export const TOPICS: { id: Topic; name: string; text: string }[] = [
  { id: "start", name: "First steps", text: "Begin a project and find your way" },
  { id: "plans", name: "Drawings and plans", text: "CAD, PDF and the plan maker" },
  { id: "design", name: "3D and design", text: "Walk inside, rooms and fronts" },
  { id: "cost", name: "Cost and rates", text: "Estimates, prices and exports" },
  { id: "site", name: "Site work", text: "Stages, payments and contractors" },
  { id: "share", name: "Customers", text: "Links, documents and visits" },
  { id: "account", name: "Team and sign-in", text: "People, roles and passwords" },
];

export interface Guide {
  id: string;
  topic: Topic;
  title: string;
  /** Other words people search with. */
  words: string;
  steps: string[];
  note?: string;
  go?: { href: string; label: string };
}

export const GUIDES: Guide[] = [
  { id: "first-project", topic: "start", title: "Start your first project", words: "new create begin house building upload", steps: ["Press “New project” in the menu on the left.", "Choose what you have: “A drawing” (DWG, DXF, PDF or a picture), “Only a plot” or “An idea”.", "Give the project a name, and choose the state and the town. Prices and norms follow from the place.", "The project opens. Its tabs lead you on: Requirements, Plans and Estimate."], note: "Admins and estimators can start projects. Other roles can open them.", go: { href: "/projects?new=1", label: "Start a project" } },
  { id: "find", topic: "start", title: "Find a project or page quickly", words: "search shortcut keyboard ctrl k open", steps: ["Press Ctrl and K together, or click “Search projects…” at the top.", "Type a few letters of the project, client, town or page.", "Press Enter to open it."] },
  { id: "look", topic: "start", title: "Switch between light and dark", words: "theme appearance night mode colour", steps: ["Open Settings in the menu.", "Under “Appearance”, choose Light, Dark or System."], go: { href: "/settings", label: "Open Settings" } },

  { id: "import", topic: "plans", title: "Add a CAD or PDF drawing", words: "dwg dxf autocad import upload floor plan file", steps: ["Open the project and go to its “Plans” tab.", "Press “Add a plan” and drop the drawing in.", "Check the walls and rooms that were found, and which floors the plan applies to.", "Open the plan to correct a wall, door or room."], note: "A picture (PNG or JPG) is laid under the sheet so you can draw over it. Walls are not read from it." },
  { id: "wrong-size", topic: "plans", title: "The drawing came in at the wrong size", words: "scale unit millimetre inch feet too big too small import", steps: ["Add the drawing again under “Plans”.", "Look for “Wrong size?” in the result.", "For DWG and DXF choose the right unit, for PDF the scale of the drawing.", "Compare one wall you know with its length on the screen before you go on."] },
  { id: "plan-maker", topic: "plans", title: "Get floor plans for an empty plot", words: "plan maker generate plot vastu layout suggest", steps: ["Open “Plan maker” in the menu.", "Enter the plot, the road side and the size of the home.", "Choose the rooms, parking and whether to plan by vastu.", "Compare the plans you get, and change a room if you like.", "Open the one you want and press “Use this plan”."], go: { href: "/planner", label: "Open the plan maker" } },
  { id: "structure", topic: "plans", title: "Design the structure", words: "structural engineer column beam slab footing steel foundation earthquake drawings bbs", steps: ["Draw the plans, and set the city under “Requirements”.", "Open the project’s “Structure” tab and press “Design the structure”.", "Read “What needs your eye”, and pick a member to see every check with its clause.", "Under “Design values” enter the soil report and tick each value that was checked for the site.", "A licensed structural engineer checks the design and signs it under “Approval”. Until then every sheet says “not for construction”."], note: "Piles, basement walls, shear walls, steel frames and load-bearing walls are not covered." },
  { id: "structure-change", topic: "plans", title: "Move a column or set a beam size myself", words: "structural change resize live column beam slab depth thickness undo", steps: ["In “Structure”, open “Model” and press “Move columns”. Drag a column on the plan, add one or take one away.", "For a size, pick a beam, slab or column and change its millimetres on the right.", "The whole building is designed again at once. Red members do not pass, and the reason stands beside them.", "Go back with Ctrl Z, or press “Keep and save” to make a new revision."], note: "A size set by hand stays until you press “Let the app size it”." },
  { id: "permit", topic: "plans", title: "Prepare the drawings for the building permit", words: "approval sanction government bbmp gba municipality corporation permit plan 2d floor plan setback far fsi blueprint submission", steps: ["Open the project’s “Approval” tab. Enter the plot as in the deed, the roads and the direction of the front.", "Drag the house on the site plan. The open spaces and limits are measured while you move it.", "Go through “Checks”. Put each point right, or say why it is right as it is.", "Fill in owner, architect and numbers under “Details”. They go into the title block and the forms.", "Take the PDF and CAD files from “Drawings”. Your architect checks, signs and hands them in."], note: "Rules differ by city and zone. The check of the office decides." },
  { id: "permit-track", topic: "plans", title: "Hand the drawings in and record the permit", words: "approval submission query objection sanction permit number valid until plinth completion occupancy certificate", steps: ["In “Approval”, open “At the office” and press “Keep set P1”. A kept set never changes.", "Hand in exactly this set, then record the date and file number.", "Record questions of the office and your answers in the same place.", "When it is approved, record the permit number and its last day. From then on the project shows that building may start."], note: "The app does not send anything to the office." },
  { id: "structure-sheets", topic: "plans", title: "Print the structural drawings and bar list", words: "structural pdf dxf cad autocad bar bending schedule bbs calculation report download", steps: ["Open “Structure” and then “Drawings”.", "Press “Print or save PDF” for the set on A3, or “CAD” for DXF files.", "“Calculations” gives the report with every check.", "The bar bending schedule for Excel is under “Steel and concrete”."] },

  { id: "walk", topic: "design", title: "Walk through a home in 3D", words: "walkthrough inside tour view camera vr", steps: ["Open the home in the “Design studio”.", "Switch to 3D and press “Walk inside”.", "Click on the floor to go there, or choose a room above the view.", "“Guided tour” walks through all rooms by itself."], go: { href: "/design", label: "Open the design studio" } },
  { id: "blank-3d", topic: "design", title: "The 3D view is empty or very slow", words: "white black screen webgl graphics lag freeze not loading", steps: ["Reload the page.", "Close other tabs with 3D views or videos.", "Use a current version of Chrome or Edge, and make sure “graphics acceleration” is on in the browser’s settings.", "If it stays empty, report it from that page with a screenshot. The technical details go along by themselves."] },
  { id: "room", topic: "design", title: "Design a room from a photo or your words", words: "concept interior kitchen bedroom reference picture ai", steps: ["Open “Room concepts” and choose the room.", "Add photos or a video of what you like, or describe it in a sentence.", "Look at the room in 3D and ask for changes in your own words.", "Press “Keep this design”. The cost follows from it."], note: "Reading photos needs a Claude API key on the server. Simple requests in words work without it.", go: { href: "/concepts", label: "Open room concepts" } },
  { id: "trends", topic: "design", title: "Use a trending design in my property", words: "trends photo idea copy real homes", steps: ["Open “Trends” and choose a section, such as Kitchens.", "Open a photo you like and press “Use in my property”.", "Choose the project and room, then “Build it there”."], note: "The room is built from our closest design in the colours of the photo. It is not an exact copy of the photo.", go: { href: "/trends", label: "Open Trends" } },
  { id: "real-photo", topic: "design", title: "Save a picture for the customer", words: "render image 4k screenshot export download", steps: ["Open the home in 3D and find the view you like.", "Press “Real photo” to have the light calculated, or “4K” to save the view as it is.", "Save the image when it is ready."] },

  { id: "estimate", topic: "cost", title: "Calculate the cost of a building", words: "estimate boq bill of quantities price budget", steps: ["Open the project and check its “Requirements”.", "Make sure the floors are right under “Plans”.", "Open “Estimate” and press “Calculate the cost”.", "Open any line to see how its quantity was worked out."], note: "After a change to the plans, press “Calculate again”. Earlier versions stay and can be compared." },
  { id: "rates", topic: "cost", title: "Use my own rates", words: "price material labour csv import company sample", steps: ["Open “Rates” in the menu.", "Change a rate in the list, or press “Import CSV” to bring in many at once. “Export CSV” gives you the right columns.", "Open the project’s estimate and press “Calculate again”."], note: "Prices are sample prices until you enter your own.", go: { href: "/rates", label: "Open Rates" } },
  { id: "export", topic: "cost", title: "Export the estimate to Excel or PDF", words: "download print quotation share xlsx", steps: ["Open the project’s “Estimate”.", "Press “Export Excel” for the table, or “Quotation as PDF” for the presentation.", "In the print window choose “Save as PDF”."] },

  { id: "start-site", topic: "site", title: "Follow the work on site", words: "progress stage photo start engineer", steps: ["Open the project and its “Site” tab, then press “Start the site”.", "Set the stages of the work.", "Update progress and press “Add photos” from the phone on site.", "All running sites are together under “Sites”."], go: { href: "/sites", label: "Open Sites" } },
  { id: "payments", topic: "site", title: "Plan the customer’s payments", words: "money received instalment due receipt", steps: ["Open the project’s “Payments” tab.", "Press “Make the payment plan” and join payments to stages or dates.", "Enter money with “Money received” when it arrives."], note: "The app keeps the record. It does not move any money." },
  { id: "contractors", topic: "site", title: "Work orders and contractors’ bills", words: "labour measurement bill retention order", steps: ["Open the project’s “Contractors” tab and press “New work order”.", "Enter what was done with “Measure the work”.", "Press “Make the bill”. Only measured work that is not billed yet goes in.", "An admin or accounts approves the bill and marks it paid."] },

  { id: "customer-link", topic: "share", title: "Give the customer their own page", words: "client link share portal progress private", steps: ["Start the site, then open the project’s “Customer” tab.", "Enter the customer’s name and phone number.", "Choose what they see: photos, the home in 3D, payments.", "Copy the link or send it by WhatsApp. They need no password."], note: "“Make a new link” closes the old one at once." },
  { id: "documents", topic: "share", title: "Send a quotation or agreement to sign", words: "document paper signature letterhead template contract", steps: ["Open “Documents” and choose a template, or describe what you need.", "Fill in the marked fields. Set your letterhead once with “Letterhead”.", "Press “Finish the document”, then “Make the link”.", "The other side reads and signs on their phone. You see it in your list."], go: { href: "/documents", label: "Open Documents" } },
  { id: "visit", topic: "share", title: "Turn a video of a home into a 3D visit", words: "property film upload tour splat buyer", steps: ["Open “Property visits” and press “New property”.", "Read “How to film a home”, then upload the original video from the phone.", "Wait until the home is built. That can take hours, and the page shows how far it is.", "Press “Send a link” to let a customer walk through it."], note: "Don’t use a video that was sent through WhatsApp. It is too blurred.", go: { href: "/visits", label: "Open Property visits" } },

  { id: "invite", topic: "account", title: "Add a person to the team", words: "user member invite colleague role permission", steps: ["Open Settings and find “Team”.", "Press “Add user”.", "Enter their name, email, a temporary password and a role.", "Tell them the password. They can change it under Settings."], note: "Only admins can do this. Each role shows what it may do.", go: { href: "/settings", label: "Open Settings" } },
  { id: "password", topic: "account", title: "Change or reset a password", words: "forgot login sign in locked", steps: ["To change your own: open Settings, find “Password” and enter the current and the new one.", "Forgot it? An admin of your company opens Settings, finds you under “Team” and chooses “Reset password”.", "No admin can be reached? Write to us from the sign-in page with “Can’t sign in?”."] },
  { id: "forbidden", topic: "account", title: "“Your role does not allow this”", words: "permission forbidden access denied missing menu", steps: ["Click your initials at the top right to see your role.", "Ask an admin to change it under Settings, “Team”."], note: "Site engineers see no prices, on purpose." },
];

const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const EMPTY = new Set("a an the i my me to of in on is it can cannot not do does how what why with for and or t s".split(" "));

/** Best first. Every word counts, in the title most. */
export function find(q: string, most = 5): Guide[] {
  const words = plain(q).split(" ").filter((w) => w.length > 1 && !EMPTY.has(w));
  if (!words.length) return [];
  const hits = (text: string, w: string) => plain(text).split(" ").some((x) => x.startsWith(w) || (w.length > 4 && x.length > 3 && w.startsWith(x)));
  return GUIDES.map((g) => ({ g, n: words.reduce((s, w) => s + (hits(g.title, w) ? 4 : hits(g.words, w) ? 3 : hits(g.steps.join(" "), w) ? 1 : 0), 0) / words.length }))
    .filter((x) => x.n >= 1.4)
    .sort((a, b) => b.n - a.n)
    .slice(0, most)
    .map((x) => x.g);
}
