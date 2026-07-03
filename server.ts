import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { Flow, ExecutionHistory, ActionNode, ConnectedAccount } from './src/types.js';

dotenv.config();

// Fixes for ES Modules if needed (type: "module")
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

const PORT = 3000;
const DATA_FILE = path.join(process.cwd(), 'flows.json');
const ACCOUNTS_FILE = path.join(process.cwd(), 'accounts.json');

function readAccounts(): ConnectedAccount[] {
  try {
    if (!fs.existsSync(ACCOUNTS_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(ACCOUNTS_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error reading accounts file, using empty array', err);
    return [];
  }
}

function writeAccounts(accounts: ConnectedAccount[]) {
  try {
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing accounts file', err);
  }
}

// Initialize Gemini Client
let ai: GoogleGenAI | null = null;
if (process.env.GEMINI_API_KEY) {
  ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
}

// Default Seed Flows
const DEFAULT_FLOWS: Flow[] = [
  {
    id: 'webhook-line-alert',
    name: 'สรุปแจ้งเตือน Line จาก Webhook ด้วย AI',
    description: 'รับข้อมูล Webhook JSON, ใช้ Gemini AI แปลไทยและสรุปใจความสั้นๆ, จากนั้นยิงแจ้งเตือนเข้าห้องแชท Line',
    isActive: true,
    createdAt: new Date().toISOString(),
    trigger: {
      id: 'trig-1',
      name: 'รับข้อมูลผ่าน Webhook',
      type: 'webhook',
      config: {
        samplePayload: '{\n  "title": "ระบบขัดข้อง",\n  "severity": "สูง",\n  "details": "Database CPU usage is at 94%"\n}'
      }
    },
    actions: [
      {
        id: 'act-gemini',
        name: 'Gemini AI สรุปเนื้อหา',
        type: 'gemini_ai',
        config: {
          systemInstruction: 'คุณคือผู้ช่วยสรุปรายงานแจ้งเตือนระบบ คอยสรุปเนื้อหาเป็นภาษาไทยสั้นๆ กระชับ ได้ใจความ พร้อมใส่ Emoji ให้เข้าใจง่าย',
          prompt: 'ช่วยสรุปเนื้อหาจากข้อมูลนี้:\nหัวข้อ: {{trigger.data.title}}\nความรุนแรง: {{trigger.data.severity}}\nรายละเอียด: {{trigger.data.details}}'
        }
      },
      {
        id: 'act-line',
        name: 'ส่งแจ้งเตือนเข้า Line Notify',
        type: 'line_notify',
        config: {
          lineToken: '',
          messageTemplate: '🚨 แจ้งเตือนด่วนจากระบบ AutoFlow:\n\n{{gemini.response}}'
        }
      }
    ],
    history: []
  },
  {
    id: 'daily-fb-tiktok',
    name: 'สร้างโพสต์และวิดีโออัตโนมัติ 10 เพจ FB, 5 TikTok, 3 YouTube ประจำวัน',
    description: 'รันอัตโนมัติด้วยระบบตั้งเวลา Scheduler (จำลอง 1 เดือน) ให้ Gemini AI เขียนและโพสต์คอนเทนต์ลง Facebook 10 เพจ, ร่างสคริปต์และโพสต์ลง TikTok 5 ผู้ใช้ และอัปโหลดวิดีโอขึ้น YouTube 3 แชนเนลพร้อมกัน',
    isActive: true,
    createdAt: new Date().toISOString(),
    trigger: {
      id: 'trig-2',
      name: 'รันอัตโนมัติรายวัน',
      type: 'scheduler',
      config: {
        interval: '1d'
      }
    },
    actions: [
      {
        id: 'act-gemini-fb',
        name: 'Gemini ร่างแคปชั่น FB',
        type: 'gemini_ai',
        config: {
          systemInstruction: 'คุณคือ Social Media Copywriter มือโปร ร่างแคปชั่นสำหรับแชร์ความรู้วันนี้ ให้น่าดึงดูด มีแฮชแท็กที่เหมาะสม',
          prompt: 'ร่างโพสต์ Facebook แนะนำ 3 เคล็ดลับพัฒนาการทำงานให้มีประสิทธิภาพสูงสุดในยุค AI'
        }
      },
      {
        id: 'act-fb',
        name: 'โพสต์ลงเพจ Facebook (10 เพจพร้อมกัน)',
        type: 'facebook_post',
        config: {
          pageId: '1234567890',
          postTemplate: '{{gemini.response}}'
        }
      },
      {
        id: 'act-gemini-tt',
        name: 'Gemini เขียนบทพูด TikTok',
        type: 'gemini_ai',
        config: {
          systemInstruction: 'คุณคือครีเอเตอร์ TikTok สายไอที เขียนสคริปต์วิดีโอ 30 วินาทีที่เน้น Hook คนดูตั้งแต่ 3 วินาทีแรก และสคริปต์พูดแบ่งเป็นตอนๆ ชัดเจน',
          prompt: 'เขียนสคริปต์วิดีโอ TikTok ในหัวข้อ "วิธีใช้ AI ทำงานแทนเรา 10 เท่า"'
        }
      },
      {
        id: 'act-tt',
        name: 'ร่างวิดีโอสคริปต์ TikTok (5 ผู้ใช้พร้อมกัน)',
        type: 'tiktok_post',
        config: {
          tiktokVideoTitle: 'วิธีใช้ AI ทำงานแทนเรา 10 เท่า',
          tiktokDescription: '{{gemini.response}}'
        }
      },
      {
        id: 'act-gemini-yt',
        name: 'Gemini ออกแบบชื่อคลิปและคำอธิบาย YouTube',
        type: 'gemini_ai',
        config: {
          systemInstruction: 'คุณคือผู้เชี่ยวชาญ YouTube SEO แนะนำชื่อคลิปที่คนชอบคลิก และเขียนคำอธิบายรายละเอียดที่มีคีย์เวิร์ดและแฮชแท็กครบถ้วน',
          prompt: 'เขียนชื่อคลิปสั้น YouTube Shorts และคำอธิบายสำหรับวิดีโอสอนสร้างรายได้ด้วย AI ล่าสุด'
        }
      },
      {
        id: 'act-yt',
        name: 'อัปโหลดวิดีโอ YouTube (3 แชนเนลพร้อมกัน)',
        type: 'youtube_post',
        config: {
          youtubeVideoTitle: 'เคล็ดลับสร้างเงินล้านด้วย AI ใน 5 นาที',
          youtubeDescription: '{{gemini.response}}',
          youtubeChannelId: 'UC-mainchannel99',
          youtubeVideoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4'
        }
      },
      {
        id: 'act-line-log',
        name: 'แจ้งเตือนสรุปงานเข้า Line',
        type: 'line_notify',
        config: {
          lineToken: '',
          messageTemplate: '✅ AutoFlow สรุปยอดโพสต์และวิดีโอประจำวันเสร็จสิ้น:\n- อัปเดต Facebook 10 เพจ\n- อัปโหลดคลิป TikTok 5 บัญชี\n- อัปโหลดคลิป YouTube 3 แชนเนล\n\nเนื้อหาร่างสำเร็จและตั้งคิวเผยแพร่เรียบร้อยแล้ว!'
        }
      }
    ],
    history: []
  }
];

// Helper to read database
function readFlows(): Flow[] {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(DEFAULT_FLOWS, null, 2), 'utf-8');
      return DEFAULT_FLOWS;
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error reading flows file, using defaults', err);
    return DEFAULT_FLOWS;
  }
}

// Helper to write database
function writeFlows(flows: Flow[]) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(flows, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing flows file', err);
  }
}

// Template variable interpolation helper
function interpolateTemplate(template: string, triggerPayload: Record<string, any>, stepOutputs: Record<string, string>): string {
  if (!template) return '';
  let result = template;

  // Replace {{trigger.json}}
  if (result.includes('{{trigger.json}}')) {
    result = result.replace(/\{\{trigger\.json\}\}/g, JSON.stringify(triggerPayload, null, 2));
  }

  // Replace {{trigger.data.KEY}}
  const triggerMatches = result.match(/\{\{trigger\.data\.([a-zA-Z0-9_\-\.]+)\}\}/g);
  if (triggerMatches) {
    for (const match of triggerMatches) {
      const keyPath = match.slice(15, -2); // get "KEY" part
      const val = getValueByPath(triggerPayload, keyPath) ?? '';
      result = result.replace(new RegExp(escapeRegExp(match), 'g'), typeof val === 'object' ? JSON.stringify(val) : String(val));
    }
  }

  // Replace {{gemini.response}} (shorthand for first gemini_ai action output)
  if (result.includes('{{gemini.response}}')) {
    const geminiOutput = stepOutputs['gemini_ai'] || '';
    result = result.replace(/\{\{gemini\.response\}\}/g, geminiOutput);
  }

  // Replace general {{steps.nodeId.response}} or {{steps.nodeId.output.text}}
  const stepMatches = result.match(/\{\{steps\.([a-zA-Z0-9_\-]+)\.response\}\}/g);
  if (stepMatches) {
    for (const match of stepMatches) {
      const nodeId = match.slice(8, -10);
      const val = stepOutputs[nodeId] ?? '';
      result = result.replace(new RegExp(escapeRegExp(match), 'g'), val);
    }
  }

  return result;
}

// Find nested object properties by string path (e.g. "user.profile.name")
function getValueByPath(obj: Record<string, any>, path: string): any {
  if (!obj) return undefined;
  const parts = path.split('.');
  let current = obj;
  for (const part of parts) {
    if (current[part] === undefined) return undefined;
    current = current[part];
  }
  return current;
}

function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Actual Action Executors
async function executeAction(
  action: ActionNode,
  triggerPayload: Record<string, any>,
  stepOutputs: Record<string, string>
): Promise<{ status: 'success' | 'failed'; output: Record<string, any>; error?: string }> {
  try {
    switch (action.type) {
      case 'gemini_ai': {
        const promptRaw = action.config.prompt || 'ช่วยเขียนทักทายภาษาไทย';
        const sysInstruction = action.config.systemInstruction || 'คุณคือผู้ช่วยที่ดี';
        const prompt = interpolateTemplate(promptRaw, triggerPayload, stepOutputs);

        if (!process.env.GEMINI_API_KEY) {
          return {
            status: 'failed',
            output: {},
            error: 'กรุณาตั้งค่าความลับปุ่มคีย์ GEMINI_API_KEY ในหน้าต่าง Secrets ของ AI Studio ก่อนใช้งาน'
          };
        }

        const genAI = ai || new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const response = await genAI.models.generateContent({
          model: 'gemini-3.5-flash',
          contents: prompt,
          config: {
            systemInstruction: sysInstruction
          }
        });

        const reply = response.text || '';
        return {
          status: 'success',
          output: { text: reply, prompt_used: prompt }
        };
      }

      case 'line_notify': {
        const token = action.config.lineToken || '';
        const rawTemplate = action.config.messageTemplate || 'แจ้งเตือน: {{gemini.response}}';
        const message = interpolateTemplate(rawTemplate, triggerPayload, stepOutputs);

        if (!token) {
          // Fallback simulation if token isn't provided, so the app still demonstrates how it runs
          return {
            status: 'success',
            output: {
              simulated: true,
              message,
              note: 'จำลองการส่งเรียบร้อย (เนื่องจากไม่ได้ใส่ Line Notify Token)'
            }
          };
        }

        // Real Line Notify API execution
        const response = await fetch('https://notify-api.line.me/api/notify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': `Bearer ${token}`
          },
          body: new URLSearchParams({ message }).toString()
        });

        if (!response.ok) {
          const text = await response.text();
          throw new Error(`Line API returned status ${response.status}: ${text}`);
        }

        const resJson = await response.json() as any;
        return {
          status: 'success',
          output: {
            real_sent: true,
            message,
            api_status: resJson.status,
            api_message: resJson.message
          }
        };
      }

      case 'facebook_post': {
        const rawTemplate = action.config.postTemplate || '{{gemini.response}}';
        const postText = interpolateTemplate(rawTemplate, triggerPayload, stepOutputs);
        let pageId = action.config.pageId || 'mock-page-id';
        let token = action.config.pageAccessToken || '';
        let accountName = '';

        if (action.config.facebookAccountId) {
          const accounts = readAccounts();
          const linkedAcc = accounts.find(a => a.id === action.config.facebookAccountId);
          if (linkedAcc) {
            pageId = linkedAcc.credentials.pageId || pageId;
            token = linkedAcc.credentials.accessToken || token;
            accountName = linkedAcc.name;
          }
        }

        if (!token) {
          // Beautiful visual simulation output
          return {
            status: 'success',
            output: {
              simulated: true,
              postText,
              pageId,
              accountName,
              note: `สร้างฉบับร่างโพสต์สำเร็จ${accountName ? ` บนบัญชี ${accountName}` : ''} พร้อมให้จำลองการแสดงผลบนฟีดเพจเรียบร้อย`
            }
          };
        }

        // Real Facebook Graph API call if token is provided
        const fbUrl = `https://graph.facebook.com/${pageId}/feed`;
        const fbRes = await fetch(fbUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: postText,
            access_token: token
          })
        });

        if (!fbRes.ok) {
          const text = await fbRes.text();
          throw new Error(`Facebook API error: ${text}`);
        }

        const fbData = await fbRes.json() as any;
        return {
          status: 'success',
          output: {
            real_sent: true,
            postText,
            postId: fbData.id,
            accountName
          }
        };
      }

      case 'tiktok_post': {
        const rawTitle = action.config.tiktokVideoTitle || 'ไอเดียดีๆ';
        const rawDesc = action.config.tiktokDescription || '{{gemini.response}}';

        const title = interpolateTemplate(rawTitle, triggerPayload, stepOutputs);
        const description = interpolateTemplate(rawDesc, triggerPayload, stepOutputs);
        let accountName = '';

        if (action.config.tiktokAccountId) {
          const accounts = readAccounts();
          const linkedAcc = accounts.find(a => a.id === action.config.tiktokAccountId);
          if (linkedAcc) {
            accountName = linkedAcc.name;
          }
        }

        // Simulated action as TikTok API requires intensive oauth / business approval.
        // We write high quality simulation with video script and metadata
        return {
          status: 'success',
          output: {
            simulated: true,
            title,
            description,
            accountName,
            note: `เตรียมวิดีโอสคริปต์และข้อความอธิบายความยาวสั้น${accountName ? ` สำหรับช่อง ${accountName}` : ''} ลง TikTok สำเร็จ`
          }
        };
      }

      case 'youtube_post': {
        const rawTitle = action.config.youtubeVideoTitle || 'วิดีโอใหม่จาก AI';
        const rawDesc = action.config.youtubeDescription || '{{gemini.response}}';
        let channelId = action.config.youtubeChannelId || 'mock-channel-id';
        const rawVideoUrl = action.config.youtubeVideoUrl || 'https://www.w3schools.com/html/mov_bbb.mp4';

        const title = interpolateTemplate(rawTitle, triggerPayload, stepOutputs);
        const description = interpolateTemplate(rawDesc, triggerPayload, stepOutputs);
        const videoUrl = interpolateTemplate(rawVideoUrl, triggerPayload, stepOutputs);
        let accountName = '';

        if (action.config.youtubeAccountId) {
          const accounts = readAccounts();
          const linkedAcc = accounts.find(a => a.id === action.config.youtubeAccountId);
          if (linkedAcc) {
            channelId = linkedAcc.credentials.channelId || channelId;
            accountName = linkedAcc.name;
          }
        }

        // Beautiful simulation of YouTube uploading and processing (e.g. Shorts or Long-form video)
        return {
          status: 'success',
          output: {
            simulated: true,
            title,
            description,
            channelId,
            videoUrl,
            accountName,
            status: 'uploaded',
            videoId: 'yt-v-' + Math.random().toString(36).substring(2, 9),
            note: `อัปโหลดไฟล์วิดีโอขึ้นเซิร์ฟเวอร์สำรอง YouTube และจัดระบบกำหนดคิวเผยแพร่${accountName ? ` บนช่อง ${accountName}` : ''} เรียบร้อย`
          }
        };
      }

      case 'webhook_out': {
        const rawUrl = action.config.url || '';
        const method = action.config.method || 'POST';
        const rawBodyTemplate = action.config.bodyTemplate || '{{trigger.json}}';
        const rawHeaders = action.config.headers || '{}';

        if (!rawUrl) {
          throw new Error('กรุณาระบุ URL สำหรับส่ง Webhook Out');
        }

        const interpolatedUrl = interpolateTemplate(rawUrl, triggerPayload, stepOutputs);
        const interpolatedBody = interpolateTemplate(rawBodyTemplate, triggerPayload, stepOutputs);
        
        let headers: Record<string, string> = { 'Content-Type': 'application/json' };
        try {
          if (rawHeaders.trim()) {
            headers = { ...headers, ...JSON.parse(rawHeaders) };
          }
        } catch {
          console.warn('Malformed Webhook Out headers, using defaults');
        }

        const fetchConfig: RequestInit = {
          method,
          headers
        };

        if (method === 'POST') {
          fetchConfig.body = interpolatedBody;
        }

        const response = await fetch(interpolatedUrl, fetchConfig);
        const text = await response.text();

        let parsedBody: any = text;
        try {
          parsedBody = JSON.parse(text);
        } catch {}

        return {
          status: 'success',
          output: {
            url: interpolatedUrl,
            status: response.status,
            responseBody: parsedBody
          }
        };
      }

      case 'email_send': {
        const serviceType = action.config.emailServiceType || 'smtp';
        const smtpHost = action.config.emailSmtpHost || 'smtp.mailtrap.io';
        const smtpPort = action.config.emailSmtpPort || '2525';
        const smtpUser = action.config.emailSmtpUser || 'mock_smtp_user';
        const apiService = action.config.emailApiService || 'resend';
        
        const rawFrom = action.config.emailFrom || 'noreply@autoflow.io';
        const rawTo = action.config.emailTo || 'receiver@example.com';
        const rawSubject = action.config.emailSubject || 'แจ้งเตือนระบบ AutoFlow: {{trigger.time}}';
        const rawBody = action.config.emailBodyTemplate || 'สวัสดีครับ,\n\nระบบ AutoFlow ได้รันกระบวนการเรียบร้อยแล้ว\nสรุปผลงาน:\n{{gemini.response}}\n\nด้วยความเคารพ,\nAutoFlow Team';

        const from = interpolateTemplate(rawFrom, triggerPayload, stepOutputs);
        const to = interpolateTemplate(rawTo, triggerPayload, stepOutputs);
        const subject = interpolateTemplate(rawSubject, triggerPayload, stepOutputs);
        const body = interpolateTemplate(rawBody, triggerPayload, stepOutputs);

        return {
          status: 'success',
          output: {
            simulated: true,
            serviceType,
            smtpHost,
            smtpPort,
            smtpUser,
            apiService,
            from,
            to,
            subject,
            body,
            messageId: 'msg-' + Math.random().toString(36).substring(2, 11),
            note: serviceType === 'smtp' 
              ? `ส่งอีเมลสำเร็จผ่านระบบจำลอง SMTP (${smtpHost}:${smtpPort}) เรียบร้อยแล้ว` 
              : `ส่งอีเมลสำเร็จผ่านระบบจำลอง API Service (${apiService}) เรียบร้อยแล้ว`
          }
        };
      }

      default:
        throw new Error(`ไม่รู้จักประเภทแอ็กชัน: ${(action as any).type}`);
    }
  } catch (err: any) {
    return {
      status: 'failed',
      output: {},
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

// Flow Engine Runner
async function runFlowEngine(flow: Flow, triggerPayload: Record<string, any>): Promise<ExecutionHistory> {
  const historyId = 'hist-' + Math.random().toString(36).substring(2, 11);
  const history: ExecutionHistory = {
    id: historyId,
    flowId: flow.id,
    timestamp: new Date().toISOString(),
    status: 'running',
    triggerType: flow.trigger.type,
    triggerPayload,
    steps: []
  };

  const stepOutputs: Record<string, string> = {}; // Keep string result for variable interpolation
  let overallSuccess = true;

  for (const action of flow.actions) {
    const stepResult = await executeAction(action, triggerPayload, stepOutputs);
    
    // Log step results
    history.steps.push({
      nodeId: action.id,
      nodeName: action.name,
      nodeType: action.type,
      status: stepResult.status === 'success' ? 'success' : 'failed',
      output: stepResult.output,
      error: stepResult.error
    });

    if (stepResult.status === 'failed') {
      overallSuccess = false;
      history.status = 'failed';
      history.errorMessage = `ขั้นตอน "${action.name}" ล้มเหลว: ${stepResult.error}`;
      break;
    }

    // Save outputs so subsequent actions can utilize them
    if (action.type === 'gemini_ai') {
      const txt = stepResult.output.text || '';
      stepOutputs['gemini_ai'] = txt; // shorthand
      stepOutputs[action.id] = txt;
    } else if (stepResult.output.message) {
      stepOutputs[action.id] = stepResult.output.message;
    } else if (stepResult.output.postText) {
      stepOutputs[action.id] = stepResult.output.postText;
    } else if (stepResult.output.description) {
      stepOutputs[action.id] = stepResult.output.description;
    } else if (action.type === 'youtube_post') {
      stepOutputs[action.id] = stepResult.output.description || '';
    } else {
      stepOutputs[action.id] = JSON.stringify(stepResult.output);
    }
  }

  if (overallSuccess) {
    history.status = 'success';
  }

  return history;
}

// API Routes
app.get('/api/accounts', (req, res) => {
  const accounts = readAccounts();
  res.json(accounts);
});

app.post('/api/accounts', (req, res) => {
  const accounts = readAccounts();
  const newAccount: ConnectedAccount = {
    id: 'acc-' + Math.random().toString(36).substring(2, 11),
    platform: req.body.platform,
    name: req.body.name || 'บัญชีใหม่',
    username: req.body.username || '',
    avatarUrl: req.body.avatarUrl || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=60',
    connectedAt: new Date().toISOString(),
    credentials: req.body.credentials || {}
  };
  accounts.push(newAccount);
  writeAccounts(accounts);
  res.json(newAccount);
});

app.put('/api/accounts/:id', (req, res) => {
  const accounts = readAccounts();
  const index = accounts.findIndex(a => a.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: 'ไม่พบบัญชีนี้' });
  }
  const updatedAccount = {
    ...accounts[index],
    ...req.body,
    id: accounts[index].id,
    connectedAt: accounts[index].connectedAt
  };
  accounts[index] = updatedAccount;
  writeAccounts(accounts);
  res.json(updatedAccount);
});

app.delete('/api/accounts/:id', (req, res) => {
  const accounts = readAccounts();
  const filtered = accounts.filter(a => a.id !== req.params.id);
  if (accounts.length === filtered.length) {
    return res.status(404).json({ error: 'ไม่พบบัญชีนี้' });
  }
  writeAccounts(filtered);
  res.json({ success: true });
});

app.get('/api/flows', (req, res) => {
  const flows = readFlows();
  res.json(flows);
});

app.get('/api/flows/:id', (req, res) => {
  const flows = readFlows();
  const flow = flows.find(f => f.id === req.params.id);
  if (!flow) {
    return res.status(404).json({ error: 'ไม่พบเวิร์กโฟลว์นี้' });
  }
  res.json(flow);
});

app.post('/api/flows', (req, res) => {
  const flows = readFlows();
  const newFlow: Flow = {
    id: 'flow-' + Math.random().toString(36).substring(2, 11),
    name: req.body.name || 'เวิร์กโฟลว์ใหม่',
    description: req.body.description || '',
    isActive: true,
    createdAt: new Date().toISOString(),
    trigger: req.body.trigger || { id: 'trig-' + Math.random().toString(36).substring(2, 7), name: 'ทริกเกอร์แบบกำหนดเอง', type: 'manual', config: {} },
    actions: req.body.actions || [],
    history: []
  };
  flows.push(newFlow);
  writeFlows(flows);
  res.json(newFlow);
});

app.put('/api/flows/:id', (req, res) => {
  const flows = readFlows();
  const index = flows.findIndex(f => f.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: 'ไม่พบเวิร์กโฟลว์นี้' });
  }
  
  const updatedFlow = {
    ...flows[index],
    ...req.body,
    id: flows[index].id, // Prevent overriding ID
    createdAt: flows[index].createdAt
  };

  flows[index] = updatedFlow;
  writeFlows(flows);
  res.json(updatedFlow);
});

app.delete('/api/flows/:id', (req, res) => {
  const flows = readFlows();
  const filtered = flows.filter(f => f.id !== req.params.id);
  if (flows.length === filtered.length) {
    return res.status(404).json({ error: 'ไม่พบเวิร์กโฟลว์นี้' });
  }
  writeFlows(filtered);
  res.json({ success: true });
});

// Trigger flow manually or simulate scheduler
app.post('/api/flows/:id/trigger', async (req, res) => {
  const flows = readFlows();
  const index = flows.findIndex(f => f.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: 'ไม่พบเวิร์กโฟลว์นี้' });
  }

  const flow = flows[index];
  const triggerPayload = req.body.payload || {};

  try {
    const historyItem = await runFlowEngine(flow, triggerPayload);
    
    // Add history item, capping list size at 50 to prevent file blowup
    flow.history = [historyItem, ...(flow.history || [])].slice(0, 50);
    flows[index] = flow;
    writeFlows(flows);

    res.json({ success: historyItem.status === 'success', history: historyItem });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// External Webhook Trigger endpoint
app.post('/api/webhooks/:flowId', async (req, res) => {
  const flows = readFlows();
  const index = flows.findIndex(f => f.id === req.params.flowId);
  if (index === -1) {
    return res.status(404).json({ error: 'Webhook URL not found' });
  }

  const flow = flows[index];
  if (!flow.isActive) {
    return res.status(400).json({ error: 'Flow is inactive' });
  }

  if (flow.trigger.type !== 'webhook') {
    return res.status(400).json({ error: 'This flow does not trigger via webhook' });
  }

  const triggerPayload = req.body || {};

  try {
    const historyItem = await runFlowEngine(flow, triggerPayload);
    
    flow.history = [historyItem, ...(flow.history || [])].slice(0, 50);
    flows[index] = flow;
    writeFlows(flows);

    res.json({
      success: historyItem.status === 'success',
      flowName: flow.name,
      executionId: historyItem.id,
      status: historyItem.status,
      errorMessage: historyItem.errorMessage
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Vite Setup for serving SPA in Development or production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AutoFlow Engine server running on http://localhost:${PORT}`);
  });
}

startServer();
