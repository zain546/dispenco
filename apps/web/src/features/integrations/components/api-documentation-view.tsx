'use client';

import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Code,
  Terminal,
  Send,
  Copy,
  Check,
  CheckCircle2,
  Zap,
  Shield,
  Layers,
  Database,
  FileText,
  DollarSign,
  Truck,
  Loader2,
  Download,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ApiKeyItem } from '@dispenco/types';
import { getPublicApiBaseUrl, integrationsApi } from '../services/integrations-api';

interface ApiDocumentationViewProps {
  apiKeys: ApiKeyItem[];
  initialTestKey?: string;
  initialSubTab?: 'endpoints' | 'quickstart' | 'sandbox';
}

const ENDPOINTS_CATALOG = [
  {
    path: '/ping',
    method: 'GET',
    title: 'Ping & Verification',
    scope: 'Any valid key',
    icon: CheckCircle2,
    description: 'Verify API credentials, check active scopes, and measure latency.',
  },
  {
    path: '/inventory',
    method: 'GET',
    title: 'Product Catalog & Stock Balances',
    scope: 'public:inventory:read',
    icon: Database,
    description: 'Query medicines, categories, barcode lookups, and store stock totals.',
  },
  {
    path: '/inventory/batches',
    method: 'GET',
    title: 'Batches & Expiry (FEFO)',
    scope: 'public:inventory:read',
    icon: Layers,
    description: 'Inspect active batches, expiry timelines, and wholesale/retail pricing.',
  },
  {
    path: '/sales',
    method: 'GET',
    title: 'Sales & Receipts',
    scope: 'public:sales:read',
    icon: FileText,
    description: 'Retrieve completed checkout sales, line items, discounts, and payment methods.',
  },
  {
    path: '/sales/ledger',
    method: 'GET',
    title: 'Accounting Ledger',
    scope: 'public:sales:read',
    icon: DollarSign,
    description: 'Export double-entry journal lines formatted for QuickBooks, Xero, or Tally.',
  },
  {
    path: '/reports/summary',
    method: 'GET',
    title: 'Financial Summary',
    scope: 'public:reports:read',
    icon: Zap,
    description: 'Aggregate gross/net sales, tax totals, average ticket size, and store KPIs.',
  },
  {
    path: '/suppliers',
    method: 'GET',
    title: 'Suppliers & Vendors',
    scope: 'public:suppliers:read',
    icon: Truck,
    description: 'Access vendor directory, lead times, contacts, and open purchase orders.',
  },
];

const LANGUAGE_LABELS: Record<'curl' | 'javascript' | 'python', string> = {
  curl: 'cURL (CLI)',
  javascript: 'JavaScript / Node',
  python: 'Python 3',
};

export function ApiDocumentationView({
  apiKeys,
  initialTestKey = '',
  initialSubTab = 'endpoints',
}: ApiDocumentationViewProps) {
  const [activeDocTab, setActiveDocTab] = useState<'endpoints' | 'quickstart' | 'sandbox'>(
    initialSubTab
  );
  const [selectedLanguage, setSelectedLanguage] = useState<'curl' | 'javascript' | 'python'>('curl');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [copiedEndpointPath, setCopiedEndpointPath] = useState<string | null>(null);
  const [copiedResponse, setCopiedResponse] = useState(false);
  const [isDownloadingSpec, setIsDownloadingSpec] = useState(false);

  // Live Console state (kept in memory only)
  const [testEndpoint, setTestEndpoint] = useState('/ping');
  const [testKey, setTestKey] = useState(initialTestKey);
  const [showTestKey, setShowTestKey] = useState(false);
  const [isLoadingTest, setIsLoadingTest] = useState(false);
  const [testResponse, setTestResponse] = useState<{
    status: number;
    statusText: string;
    durationMs: number;
    headers: Record<string, string>;
    data: unknown;
  } | null>(null);

  useEffect(() => {
    if (initialTestKey) {
      setTestKey(initialTestKey);
    }
  }, [initialTestKey]);

  useEffect(() => {
    setActiveDocTab(initialSubTab);
  }, [initialSubTab]);

  const baseUrl = getPublicApiBaseUrl();

  const getSampleCode = () => {
    const keyToUse = testKey.trim() || 'dsp_live_YOUR_API_KEY_HERE';

    if (selectedLanguage === 'curl') {
      return `# Retrieve store inventory balances
curl -X GET "${baseUrl}/inventory?limit=25" \\
  -H "x-api-key: ${keyToUse}" \\
  -H "Accept: application/json"`;
    }

    if (selectedLanguage === 'javascript') {
      return `// Node.js (fetch)
async function fetchInventory() {
  const response = await fetch('${baseUrl}/inventory?limit=25', {
    headers: {
      'x-api-key': '${keyToUse}',
      'Accept': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(\`API request failed: \${response.status}\`);
  }

  return response.json();
}

fetchInventory().then(console.log).catch(console.error);`;
    }

    return `# Python (requests)
import requests

response = requests.get(
    "${baseUrl}/inventory",
    headers={"x-api-key": "${keyToUse}", "Accept": "application/json"},
    params={"limit": 25},
    timeout=15,
)
response.raise_for_status()
print(response.json())`;
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(getSampleCode());
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 2000);
      toast.success('Snippet copied');
    } catch {
      toast.error('Failed to copy snippet');
    }
  };

  const handleCopyEndpoint = async (path: string) => {
    try {
      await navigator.clipboard.writeText(`${baseUrl}${path}`);
      setCopiedEndpointPath(path);
      setTimeout(() => setCopiedEndpointPath(null), 2000);
      toast.success('Endpoint URL copied');
    } catch {
      toast.error('Failed to copy URL');
    }
  };

  const handleDownloadOpenApi = async () => {
    setIsDownloadingSpec(true);
    try {
      const spec = await integrationsApi.getOpenApiSpec();
      const blob = new Blob([JSON.stringify(spec, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'dispenco-public-api-v1.openapi.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('OpenAPI 3.0 specification downloaded');
    } catch {
      toast.error('Failed to download OpenAPI spec');
    } finally {
      setIsDownloadingSpec(false);
    }
  };

  const handleTestInSandbox = (path: string) => {
    setTestEndpoint(path);
    setActiveDocTab('sandbox');
  };

  const handleCopyResponse = async () => {
    if (!testResponse) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(testResponse.data, null, 2));
      setCopiedResponse(true);
      setTimeout(() => setCopiedResponse(false), 2000);
      toast.success('Response JSON copied');
    } catch {
      toast.error('Failed to copy response');
    }
  };

  const handleRunPlaygroundTest = async () => {
    if (!testKey.trim()) {
      toast.error('Paste an API secret key to run a live test');
      return;
    }

    setIsLoadingTest(true);
    setTestResponse(null);
    try {
      const res = await integrationsApi.testPublicEndpoint(testEndpoint, testKey);
      setTestResponse(res);
      if (res.status >= 200 && res.status < 300) {
        toast.success(`Request succeeded (${res.status})`);
      } else {
        toast.warning(`Endpoint returned ${res.status} ${res.statusText}`);
      }
    } catch {
      toast.error('Console request failed');
    } finally {
      setIsLoadingTest(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Metadata Strip + OpenAPI Download */}
      <div className="rounded-2xl border border-border/80 bg-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <Badge variant="outline" className="gap-1 bg-primary/10 text-primary border-primary/25 font-semibold">
            Read-Only v1
          </Badge>
          <Badge variant="secondary" className="gap-1 font-medium">
            <Shield className="size-3 text-success" aria-hidden="true" />
            <span>x-api-key Auth</span>
          </Badge>
          <Badge variant="secondary" className="gap-1 font-medium">
            <Database className="size-3 text-primary" aria-hidden="true" />
            <span>Tenant-Isolated</span>
          </Badge>
          {apiKeys.length === 0 && (
            <span className="text-muted-foreground ml-1">
              Generate a key first to test requests.
            </span>
          )}
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isDownloadingSpec}
          onClick={() => void handleDownloadOpenApi()}
          className="h-8 px-3 gap-1.5 text-xs shrink-0 w-full sm:w-auto"
        >
          {isDownloadingSpec ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Download className="size-3.5 text-primary" />
          )}
          <span>OpenAPI JSON</span>
        </Button>
      </div>

      {/* Sub-Tabs: Endpoints | Quickstart | Live Console */}
      <Tabs
        value={activeDocTab}
        onValueChange={(val) =>
          setActiveDocTab(val as 'endpoints' | 'quickstart' | 'sandbox')
        }
        className="space-y-4"
      >
        <TabsList className="grid grid-cols-3 w-full sm:max-w-md h-9 p-1 bg-muted/60 rounded-xl border border-border/60">
          <TabsTrigger
            value="endpoints"
            className="gap-1.5 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            <Layers className="size-3.5" aria-hidden="true" />
            <span>Endpoints</span>
          </TabsTrigger>
          <TabsTrigger
            value="quickstart"
            className="gap-1.5 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            <Code className="size-3.5" aria-hidden="true" />
            <span>Quickstart</span>
          </TabsTrigger>
          <TabsTrigger
            value="sandbox"
            className="gap-1.5 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            <Terminal className="size-3.5" aria-hidden="true" />
            <span>Live Console</span>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Endpoints Reference */}
        <TabsContent value="endpoints" className="mt-0">
          <div className="rounded-2xl border border-border/80 bg-card divide-y divide-border/60 overflow-hidden shadow-xs">
            {ENDPOINTS_CATALOG.map((ep) => {
              const Icon = ep.icon;
              const isCopied = copiedEndpointPath === ep.path;

              return (
                <div
                  key={ep.path}
                  className="p-3.5 sm:p-4 hover:bg-muted/20 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="size-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs sm:text-sm text-foreground">
                          {ep.title}
                        </span>
                        <Badge
                          variant="outline"
                          className="font-mono text-[10px] bg-muted/30 text-muted-foreground border-border/70"
                        >
                          {ep.scope}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                        {ep.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-border/40">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Badge
                        variant="outline"
                        className="font-mono text-[10px] bg-success/12 text-success border-success/30 font-semibold px-1.5 py-0 shrink-0"
                      >
                        {ep.method}
                      </Badge>
                      <code className="text-[11px] font-mono bg-muted/70 px-2 py-0.5 rounded border border-border/60 text-foreground truncate">
                        /public/v1{ep.path}
                      </code>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleCopyEndpoint(ep.path)}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                        aria-label={`Copy full URL for ${ep.path}`}
                        title="Copy full endpoint URL"
                      >
                        {isCopied ? (
                          <Check className="size-3.5 text-success" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleTestInSandbox(ep.path)}
                        className="h-7 px-2.5 text-[11px] font-semibold gap-1 text-primary hover:text-primary"
                        title="Test in Live Console"
                      >
                        <Terminal className="size-3" aria-hidden="true" />
                        <span className="hidden sm:inline">Test</span>
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </TabsContent>

        {/* Tab 2: Quickstart Code Snippets */}
        <TabsContent value="quickstart" className="mt-0">
          <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
            <CardHeader className="p-4 pb-3 border-b border-border/60">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-sm font-semibold text-foreground">
                    Sample Integration Code
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    Ready-to-run snippets pointing to your API base URL.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  <Select
                    value={selectedLanguage}
                    onValueChange={(val) =>
                      setSelectedLanguage(val as 'curl' | 'javascript' | 'python')
                    }
                  >
                    <SelectTrigger className="w-40 h-8.5 text-xs bg-muted/20">
                      <SelectValue>{LANGUAGE_LABELS[selectedLanguage]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="curl">cURL (CLI)</SelectItem>
                      <SelectItem value="javascript">JavaScript / Node</SelectItem>
                      <SelectItem value="python">Python 3</SelectItem>
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8.5 px-3 gap-1.5 text-xs font-semibold"
                    onClick={() => void handleCopyCode()}
                  >
                    {copiedSnippet ? (
                      <>
                        <Check className="size-3.5 text-success" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5 text-primary" />
                        <span>Copy</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <pre className="p-4 bg-zinc-950 text-zinc-100 text-xs font-mono overflow-x-auto leading-relaxed select-all">
                {getSampleCode()}
              </pre>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Interactive Live Console */}
        <TabsContent value="sandbox" className="mt-0">
          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardHeader className="p-4 pb-3 border-b border-border/60">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Terminal className="size-4 text-primary" aria-hidden="true" />
                <span>Interactive Live Console</span>
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                Run live GET requests with your API key and inspect JSON payloads and rate-limit headers.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Key Input */}
                <div className="space-y-1.5">
                  <Label htmlFor="sandbox-key" className="text-xs font-semibold">
                    API Secret Key
                  </Label>
                  <div className="relative">
                    <Input
                      id="sandbox-key"
                      type={showTestKey ? 'text' : 'password'}
                      placeholder="dsp_live_••••••••••••••••"
                      value={testKey}
                      onChange={(e) => setTestKey(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      className="font-mono text-xs h-9 pr-16 bg-muted/20"
                    />
                    <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                      {testKey && (
                        <button
                          type="button"
                          onClick={() => setTestKey('')}
                          className="p-1 text-muted-foreground hover:text-foreground rounded"
                          aria-label="Clear API key"
                          title="Clear"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowTestKey((prev) => !prev)}
                        className="p-1 text-muted-foreground hover:text-foreground rounded"
                        aria-label={showTestKey ? 'Hide API key' : 'Show API key'}
                        title={showTestKey ? 'Hide key' : 'Show key'}
                      >
                        {showTestKey ? (
                          <EyeOff className="size-3.5" />
                        ) : (
                          <Eye className="size-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Kept in memory only — never stored in browser storage.
                  </p>
                </div>

                {/* Endpoint Select */}
                <div className="space-y-1.5">
                  <Label htmlFor="sandbox-endpoint" className="text-xs font-semibold">
                    Endpoint
                  </Label>
                  <Select value={testEndpoint} onValueChange={setTestEndpoint}>
                    <SelectTrigger id="sandbox-endpoint" className="w-full font-mono text-xs h-9 bg-muted/20">
                      <SelectValue>{`GET /public/v1${testEndpoint}`}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {ENDPOINTS_CATALOG.map((ep) => (
                        <SelectItem key={ep.path} value={ep.path}>
                          {ep.method} /public/v1{ep.path}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground truncate">
                    Target: <code className="font-mono">{baseUrl}{testEndpoint}</code>
                  </p>
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleRunPlaygroundTest()}
                  disabled={isLoadingTest || !testKey.trim()}
                  className="w-full sm:w-auto h-9 px-4 gap-1.5 font-semibold text-xs"
                >
                  {isLoadingTest ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="size-3.5" />
                      <span>Send Request</span>
                    </>
                  )}
                </Button>
              </div>

              {/* Response Panel */}
              {testResponse && (
                <div className="space-y-2.5 pt-3 border-t border-border/60 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge
                        variant={
                          testResponse.status >= 200 && testResponse.status < 300
                            ? 'outline'
                            : 'destructive'
                        }
                        className={
                          testResponse.status >= 200 && testResponse.status < 300
                            ? 'font-mono text-[11px] font-semibold bg-success/12 text-success border-success/30'
                            : 'font-mono text-[11px] font-semibold'
                        }
                      >
                        {testResponse.status} {testResponse.statusText}
                      </Badge>
                      <span className="text-muted-foreground text-[11px] tabular-nums">
                        {testResponse.durationMs}ms
                      </span>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 font-mono text-[11px] text-muted-foreground">
                      <span>Limit: {testResponse.headers['x-ratelimit-limit'] ?? '--'}</span>
                      <span>•</span>
                      <span>Left: {testResponse.headers['x-ratelimit-remaining'] ?? '--'}</span>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleCopyResponse()}
                        className="h-6 px-2 text-[11px] gap-1 text-muted-foreground hover:text-foreground ml-1"
                      >
                        {copiedResponse ? (
                          <Check className="size-3 text-success" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                        <span>Copy</span>
                      </Button>
                    </div>
                  </div>

                  <pre className="w-full max-w-full p-3.5 bg-zinc-950 text-zinc-100 rounded-xl text-xs font-mono max-h-96 overflow-auto leading-relaxed border border-border/50 select-all">
                    {JSON.stringify(testResponse.data, null, 2)}
                  </pre>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
