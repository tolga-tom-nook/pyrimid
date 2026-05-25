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

function normalizeSubmittedUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    return {
      submitted_url: parsed.toString(),
      host: parsed.hostname,
      path: parsed.pathname,
      is_github_repo: parsed.hostname === 'github.com' && parsed.pathname.split('/').filter(Boolean).length >= 2,
      is_public_mcp_endpoint: /\/mcp\/?$/i.test(parsed.pathname) || parsed.pathname.includes('/api/mcp'),
    };
  } catch {
    return {
      submitted_url: rawUrl,
      host: 'invalid-url',
      path: '',
      is_github_repo: false,
      is_public_mcp_endpoint: false,
    };
  }
}

function inferMcpPaidTools(target: ReturnType<typeof normalizeSubmittedUrl>) {
  const source = `${target.host} ${target.path}`.toLowerCase();
  const tools = [
    {
      tool: 'premium_search',
      price_usdc: 0.05,
      reason: 'Search and retrieval calls are easy to meter per request and useful as low-friction paid MCP tools.',
      route_shape: 'GET /api/paid/search?q={query} → 402 until X-PAYMENT or X-PAYMENT-TX is supplied',
    },
    {
      tool: 'deep_audit',
      price_usdc: 0.25,
      reason: 'Higher-compute analysis can carry a larger per-call price while keeping a free metadata/discovery surface.',
      route_shape: 'POST /api/paid/audit → 402 with accepts[] metadata before running expensive analysis',
    },
    {
      tool: 'export_report',
      price_usdc: 0.1,
      reason: 'Structured JSON/CSV exports are clear value boundaries for agent buyers and are simple to cache by proof tx.',
      route_shape: 'GET /api/paid/export/{id} → verify paid proof, then return signed report payload',
    },
  ];

  if (source.includes('github.com')) {
    return [
      {
        tool: 'repo_health_scan',
        price_usdc: 0.1,
        reason: 'GitHub-hosted MCP projects can sell package/repo readiness checks without needing private repo access.',
        route_shape: 'GET /api/paid/repo-health?repo=owner/name → 402, then return tests/docs/security checklist',
      },
      ...tools.slice(0, 2),
    ];
  }

  if (source.includes('data') || source.includes('search')) {
    return [tools[0], tools[2], tools[1]];
  }

  return tools;
}

function mcpServerAudit(rawUrl: string) {
  const target = normalizeSubmittedUrl(rawUrl);
  const recommendedPaidTools = inferMcpPaidTools(target);
  const baseProductId = target.host === 'invalid-url'
    ? 'mcp-server-audit-target'
    : target.host.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 36) || 'mcp-server';

  return {
    url: target.submitted_url,
    target,
    recommended_paid_tools: recommendedPaidTools,
    pricing_recommendations: recommendedPaidTools.map((item) => ({
      tool: item.tool,
      suggested_price: `$${item.price_usdc.toFixed(2)} USDC`,
      rationale: item.reason,
    })),
    x402_route_shape: {
      discovery: 'Keep tools/list, /.well-known/mcp.json, and a free health endpoint unauthenticated.',
      protected_call: 'Return HTTP 402 with accepts[] metadata before any paid tool execution; accept X-PAYMENT or X-PAYMENT-TX on retry.',
      headers: ['X-PAYMENT-REQUIRED', 'X-Pyrimid-Vendor', 'X-Pyrimid-Product'],
      network: 'base',
      asset: 'USDC',
    },
    catalog_metadata: {
      vendor_id: target.host === 'invalid-url' ? 'mcp-vendor' : target.host.split('.')[0].replace(/[^a-z0-9-]/gi, '-').toLowerCase(),
      product_id: `${baseProductId}-paid-tools`,
      category: target.is_github_repo ? 'developer-tools' : 'mcp-tools',
      tags: ['mcp', 'x402', 'base-usdc', 'paid-tools', target.is_github_repo ? 'github' : 'agent-api'],
      affiliate_bps: 2500,
      endpoint: target.is_public_mcp_endpoint ? target.submitted_url : `${target.submitted_url.replace(/\/$/, '')}/api/paid/{tool}`,
      output_schema: {
        type: 'object',
        required: ['tool', 'result', 'freshness', 'payment_tx'],
        properties: {
          tool: { type: 'string' },
          result: { type: 'object' },
          freshness: { type: 'object' },
          payment_tx: { type: 'string' },
        },
      },
    },
    risk_notes: [
      target.host === 'invalid-url' ? 'Submitted URL is not parseable; require a public MCP URL or GitHub repo before listing.' : 'Verify the endpoint is publicly reachable before catalog listing.',
      'Keep free MCP discovery separate from paid execution so agents can preview tools without spending.',
      'Do not request private keys, seed phrases, broad OAuth scopes, or private repository access from buyers.',
      'Cache paid responses by payment proof where safe to avoid duplicate charges for retries.',
    ],
    next_steps: [
      'Publish a free tools/list response and server card with paid tool descriptions.',
      'Add an x402 402 response on paid routes with Pyrimid vendor/product metadata.',
      'Register the product in the Pyrimid catalog using the catalog_metadata payload.',
      'Run an unpaid probe that confirms HTTP 402 before any live paid transaction.',
    ],
  };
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
      return {
        segment,
        leads: [
          { segment: 'mcp', target: 'MCP servers with paid/data-heavy tools', pitch: 'Add optional x402 payment gate + Pyrimid catalog listing.' },
          { segment: 'agent-frameworks', target: 'Agent frameworks with marketplace/plugin systems', pitch: 'Let builders sell tools to agents with Base USDC settlement.' },
          { segment: 'api-tools', target: 'AI API services with per-call cost', pitch: 'Turn API calls into agent-purchasable products.' },
        ],
      };
    }
    case 'mcp-server-audit': {
      const url = query.url || query.repo || 'https://example.com/mcp';
      return {
        audit: mcpServerAudit(url),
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
