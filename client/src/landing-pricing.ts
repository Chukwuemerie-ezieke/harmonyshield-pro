// Fills the landing page's pricing cards from GET /api/plans, so prices can change with a
// config update instead of an edit to the page. The page already shows a fallback card.

interface Plan {
  id: string;
  name: string;
  priceNaira: number | null;
  period: string;
  features: string[];
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });

async function renderPlans() {
  const target = document.getElementById("plans");
  if (!target) return;
  try {
    const res = await fetch("/api/plans", { headers: { Accept: "application/json" } });
    if (!res.ok) return;
    const { plans } = (await res.json()) as { plans: Plan[] };
    if (!plans.length) return;
    target.replaceChildren(
      ...plans.map((plan) => {
        const card = el("div", "card plan");
        card.appendChild(el("h3", undefined, plan.name));
        card.appendChild(el("p", "price", plan.priceNaira ? naira.format(plan.priceNaira) : "Price on request"));
        if (plan.priceNaira && plan.period) card.appendChild(el("p", "period", plan.period));
        const list = el("ul", "checks");
        for (const f of plan.features) list.appendChild(el("li", undefined, f));
        card.appendChild(list);
        return card;
      }),
    );
  } catch {
    // Keep the fallback card that is already on the page.
  }
}

void renderPlans();
