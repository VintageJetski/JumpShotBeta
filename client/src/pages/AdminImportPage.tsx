import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Database, Upload, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';

export default function AdminImportPage() {
  const [password, setPassword] = useState('');
  const [jsonData, setJsonData] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    teams?: { inserted: number; skipped: number };
    players?: { inserted: number; skipped: number };
    message?: string;
  } | null>(null);

  const handleImport = async () => {
    setResult(null);
    
    if (!password) {
      setResult({ success: false, message: 'Please enter the admin password' });
      return;
    }
    
    if (!jsonData) {
      setResult({ success: false, message: 'Please paste the JSON data' });
      return;
    }
    
    try {
      setImporting(true);
      
      // Parse JSON to validate it
      let parsedData;
      try {
        parsedData = JSON.parse(jsonData);
      } catch (e) {
        setResult({ success: false, message: 'Invalid JSON format. Please check your data.' });
        setImporting(false);
        return;
      }
      
      // Send to backend
      const response = await apiRequest('POST', '/api/admin/import-data', {
        password,
        data: parsedData
      });
      
      const result = await response.json();
      setResult(result);
    } catch (error) {
      setResult({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Import failed'
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <Card className="bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-6 w-6 text-blue-500" />
            Admin Data Import
          </CardTitle>
          <CardDescription>
            Import teams and players data into the production database
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Password Input */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Admin Password</label>
            <Input
              type="password"
              placeholder="Enter admin password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              data-testid="input-admin-password"
            />
            <p className="text-xs text-muted-foreground">
              Default password: import2024 (can be set via ADMIN_IMPORT_PASSWORD secret)
            </p>
          </div>

          {/* JSON Data Input */}
          <div className="space-y-2">
            <label className="text-sm font-medium">JSON Data</label>
            <Textarea
              placeholder='Paste your dev-data-export.json content here...'
              value={jsonData}
              onChange={(e) => setJsonData(e.target.value)}
              rows={15}
              className="font-mono text-xs"
              data-testid="textarea-json-data"
            />
            <p className="text-xs text-muted-foreground">
              Paste the entire contents of dev-data-export.json
            </p>
          </div>

          {/* Import Button */}
          <Button 
            onClick={handleImport} 
            disabled={importing}
            className="w-full"
            data-testid="button-import"
          >
            {importing ? (
              <>
                <Upload className="h-4 w-4 mr-2 animate-spin" />
                Importing...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4 mr-2" />
                Import Data
              </>
            )}
          </Button>

          {/* Result Display */}
          {result && (
            <Alert variant={result.success ? "default" : "destructive"}>
              {result.success ? (
                <CheckCircle className="h-4 w-4" />
              ) : result.message?.includes('Unauthorized') ? (
                <AlertCircle className="h-4 w-4" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              <AlertDescription>
                {result.success ? (
                  <div className="space-y-2">
                    <p className="font-semibold">Import Successful!</p>
                    <div className="text-sm">
                      <p>Teams: {result.teams?.inserted} inserted, {result.teams?.skipped} already existed</p>
                      <p>Players: {result.players?.inserted} inserted, {result.players?.skipped} already existed</p>
                    </div>
                    <p className="text-sm mt-4 text-green-400">
                      ✅ Your production database is now synced with development!
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="font-semibold">Import Failed</p>
                    <p className="text-sm">{result.message}</p>
                  </div>
                )}
              </AlertDescription>
            </Alert>
          )}

          {/* Instructions */}
          <div className="mt-6 p-4 bg-blue-500/10 rounded-lg border border-blue-500/20">
            <h3 className="font-semibold text-sm mb-2 flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              How to Use
            </h3>
            <ol className="text-sm text-muted-foreground space-y-1 list-decimal list-inside">
              <li>Run <code className="bg-black/30 px-1 rounded">npx tsx scripts/export-dev-data.ts</code> in development</li>
              <li>Copy the entire contents of the generated dev-data-export.json file</li>
              <li>Paste it into the JSON Data field above</li>
              <li>Enter the admin password (default: import2024)</li>
              <li>Click Import Data</li>
            </ol>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
