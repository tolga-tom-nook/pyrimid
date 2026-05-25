import { NextRequest, NextResponse } from 'next/server';
import { getSeedProduct, paymentRequirement } from '@/lib/seed-products';
import { verifyPyrimidPaymentTx } from '@/lib/payment-verification';

function paymentRequired(req: NextRequest, product: NonNullable<ReturnType<typeof getSeedProduct>>) {
  const requirement = paymentRequirement(product, req.url);
  return NextResponse.json(
    {
      error: 'payment_required',
      message: `Pay ${product.price_display} USDC on Base through Pyrimid, then retry with X-PAYMENT or X-PAYMENT-TX.`,
      accepts: [requirement],
      docs: 'https://pyrimid.ai/quickstart',
      catalog: 'https://pyrimid.ai/api/v1/catalog?source=pyrimid-seed',
    },
    {
      status: 402,
      headers: {
        'X-PAYMENT-REQUIRED': JSON.stringify(requirement),
        'X-Pyrimid-Vendor': product.vendor_id,
        'X-Pyrimid-Product': product.product_id,
        'Cache-Control': 'no-store',
      },
    }
  );
}

function payload(productId: string, req: NextRequest, proof: string) {
  const query = Object.fromEntries(req.nextUrl.searchParams.entries());

  switch (productId) {
    case 'mya-agent-enrichment': {
      const agent = query.agent || 'demo-agent';
      return {
        enrichment: {
          agent,
          category: 'developer-tools',
          agent_readable_summary: `${agent} can monetize API calls by exposing paid tools through x402 and listing them in the Pyrimid catalog.`,
          monetization_angle: 'Package one high-value tool as a paid MCP/API endpoint priced $0.05-$0.25 per call.',
          suggested_cta: 'Claim listing → add paid tool → route purchases through Pyrimid.',
        },
      };
    }
    case 'mya-category-scout': {
      const category = query.category || 'developer-tools';
      return {
        category,
        agents: [
          { name: 'MCP server vendors', fit: 'high', reason: 'Already expose tool interfaces; easiest path to paid tools.' },
          { name: 'AI API wrappers', fit: 'high', reason: 'Usage-based value maps cleanly to x402 per-call pricing.' },
          { name: 'agent directories', fit: 'medium', reason: 'Can route discovery traffic into paid vendor listings.' },
        ],
      };
    }
    case 'vendor-lead-discovery': {
      const segment = query.segment || 'mcp';
      const normalizedSegment = segment.toLowerCase();
      const allLeads = [
        {
          segment: 'mcp',
          target: 'MCP servers exposing data-heavy tools',
          example_targets: ['search/index MCPs', 'repo-analysis MCPs', 'market-data MCPs'],
          buyer_value: 'Agents can buy a single high-signal tool result instead of integrating a whole SaaS account.',
          pitch: 'Add an optional x402 402/accepts[] gate for one premium tool, then list it in the Pyrimid catalog with an MCP server card.',
          suggested_paid_tool: 'POST /mcp/tools/premium-search priced at $0.05-$0.25 per successful call',
          route_shape: 'Unauthenticated request returns HTTP 402 with accepts[]; paid retry returns JSON result plus payment_tx.',
          score: 94,
          next_action: 'Audit tools/list for expensive or proprietary tools and package the best one as a Pyrimid seed product.',
        },
        {
          segment: 'agent-frameworks',
          target: 'Agent frameworks with plugin or marketplace systems',
          example_targets: ['AI agent app stores', 'automation workflow builders', 'agent SDK templates'],
          buyer_value: 'Framework users need a standard way to sell reusable tools to other agents.',
          pitch: 'Ship a tiny Pyrimid/x402 starter plugin that wraps existing tool handlers behind per-call Base USDC payments.',
          suggested_paid_tool: 'GET /api/paid/plugin-template with catalog metadata and affiliateBps enabled',
          route_shape: 'Framework middleware checks X-PAYMENT-TX before invoking a registered paid tool handler.',
          score: 88,
          next_action: 'Open a docs/example PR that turns one demo tool into a paid tool template.',
        },
        {
          segment: 'api-tools',
          target: 'AI API services with visible marginal compute or data costs',
          example_targets: ['enrichment APIs', 'lead scoring APIs', 'LLM wrappers with private datasets'],
          buyer_value: 'Per-call pricing maps directly to x402 and lets buyer agents avoid subscriptions.',
          pitch: 'Expose one high-margin JSON endpoint through Pyrimid so agents can purchase only the call they need.',
          suggested_paid_tool: 'GET /api/v1/paid/enrich?target=... priced at $0.10-$0.50',
          route_shape: 'Free preview returns schema and 402 payment requirement; paid call returns enrichment payload.',
          score: 84,
          next_action: 'Prioritize APIs that already publish OpenAPI/llms.txt/agents.txt because catalog ingestion is low-friction.',
        },
      ];
      const leads = allLeads.filter((lead) => normalizedSegment === 'all' || lead.segment === normalizedSegment);
      return {
        segment,
        lead_count: leads.length,
        scoring_model: {
          factors: ['agent purchasability', 'per-call value', 'implementation effort', 'catalog readiness', 'affiliate distribution fit'],
          best_fit_threshold: 80,
        },
        leads: leads.length > 0 ? leads : allLeads,
        outreach_template: 'I found one API/tool call agents already need. We can wrap it with x402, publish Pyrimid catalog metadata, and split affiliate distribution without changing your core product.',
        pyrimid_integration_checklist: [
          'Pick one premium result-producing route or MCP tool',
          'Return HTTP 402 with x402 accepts[] metadata before payment',
          'Verify X-PAYMENT-TX on Base USDC before execution',
          'Publish product_id, vendor_id, output_schema, endpoint, and affiliateBps in the Pyrimid catalog',
          'Add a reproducible buyer-agent curl example',
        ],
      };
    }
    case 'mcp-server-audit': {
      const url = query.url || 'https://example.com/mcp';
      return {
        audit: {
          url,
          recommended_paid_tools: ['search', 'enrich', 'export', 'analyze'],
          pricing: '$0.01-$0.25 per call depending on compute/data cost',
          integration_steps: [
            'Add 402 response with x402 accepts[] metadata',
            'Register vendor/product in Pyrimid catalog',
            'Expose tool schema in MCP server card',
            'Add affiliateBps for distribution agents',
          ],
        },
      };
    }
    case 'x402-integration-plan': {
      const service = query.service || 'agent-api';
      return {
        plan: {
          service,
          route_shape: 'GET /api/paid/{tool} returns 402 until X-PAYMENT or X-PAYMENT-TX is supplied',
          payment_network: 'Base USDC',
          pyrimid_metadata: ['vendorId', 'productId', 'affiliateBps', 'endpoint', 'output_schema'],
          launch_checklist: ['publish llms.txt', 'publish agents.txt', 'submit MCP server card', 'list product in Pyrimid catalog'],
        },
      };
    }
    default:
      return { result: 'unknown_seed_product' };
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ product: string }> }) {
  const { product: productId } = await context.params;
  const product = getSeedProduct(productId);

  if (!product) {
    return NextResponse.json(
      { error: 'not_found', message: 'Unknown Pyrimid seed product', catalog: 'https://pyrimid.ai/api/v1/catalog' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const proof = req.headers.get('x-payment-tx') || req.headers.get('x-payment');
  if (!proof) return paymentRequired(req, product);

  const verification = await verifyPyrimidPaymentTx(proof, product.price_usdc);
  if (!verification.valid) {
    return NextResponse.json(
      {
        error: 'payment_invalid',
        message: verification.reason || 'Payment could not be verified on Base',
        docs: 'https://pyrimid.ai/quickstart',
        proof: 'https://pyrimid.ai/proof',
      },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json({
    product_id: product.product_id,
    vendor_id: product.vendor_id,
    payment_tx: verification.txHash,
    payment_amount: verification.amount?.toString(),
    buyer: verification.buyer,
    ...payload(product.product_id, req, proof),
    routed_by: 'pyrimid',
    links: {
      docs: 'https://pyrimid.ai/quickstart',
      proof: 'https://pyrimid.ai/proof',
      stats: 'https://pyrimid.ai/stats',
      catalog: 'https://pyrimid.ai/api/v1/catalog',
    },
  }, { headers: { 'Cache-Control': 'no-store' } });
}
