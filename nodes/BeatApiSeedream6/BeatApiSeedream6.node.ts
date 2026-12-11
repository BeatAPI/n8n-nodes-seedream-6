import crypto from 'node:crypto';
import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';

export class BeatApiSeedream6 implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'BeatAPI Seedream 6',
    name: 'n8nnodesseedream6',
    icon: 'file:beatapi.svg',
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"]}}',
    description: "Seedream 6 watchlist integration running today on BeatAPI live Seedream 5.5 & Beta (from $0.0149/img, 25% off BytePlus, 10 refs & transparent PNG layers).",
    defaults: { name: 'BeatAPI Seedream 6' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [{ name: 'beatApiApi', required: true }],
    properties: [
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        options: [
          { name: 'Generate / Edit Image', value: 'generate', action: 'Generate or edit image with Seedream 6' },
          { name: 'Get Task Result', value: 'getTask', action: 'Get BeatAPI task result' },
        ],
        default: 'generate',
      },
      {
        displayName: 'Model ID',
        name: 'model',
        type: 'string',
        default: "seedream-5.5",
        displayOptions: { hide: { operation: ['getTask'] } },
        description: 'Live BeatAPI model ID (supported: seedream-5.5, seedream-5.5-beta, seedream-5-pro, seedream-5-lite; override when next-gen ships).',
      },
      {
        displayName: 'Prompt',
        name: 'prompt',
        type: 'string',
        typeOptions: { rows: 4 },
        default: '',
        required: true,
        displayOptions: { hide: { operation: ['getTask'] } },
      },
      {
        displayName: 'Resolution',
        name: 'resolution',
        type: 'options',
        options: [{"name":"1K","value":"1K"},{"name":"1.5K","value":"1.5K"},{"name":"2K","value":"2K"}],
        default: "2K",
        displayOptions: { hide: { operation: ['getTask'] } },
      },
      {
        displayName: 'Aspect Ratio',
        name: 'aspectRatio',
        type: 'options',
        options: [{"name":"auto","value":"auto"},{"name":"1:1","value":"1:1"},{"name":"4:3","value":"4:3"},{"name":"3:4","value":"3:4"},{"name":"16:9","value":"16:9"},{"name":"9:16","value":"9:16"},{"name":"2:3","value":"2:3"},{"name":"3:2","value":"3:2"},{"name":"21:9","value":"21:9"}],
        default: "1:1",
        displayOptions: { hide: { operation: ['getTask'] } },
      },
      {
        displayName: 'Reference Image URLs (Comma-Separated)',
        name: 'imageUrls',
        type: 'string',
        default: '',
        displayOptions: { show: { operation: ['generate'] } },
      },
      
      
      
      {
        displayName: 'Task ID',
        name: 'taskId',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { operation: ['getTask'] } },
      },
      {
        displayName: 'Wait Until Completed',
        name: 'waitUntilDone',
        type: 'boolean',
        default: true,
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const out: INodeExecutionData[] = [];
    const creds = await this.getCredentials('beatApiApi');
    const baseUrl = String(creds.baseUrl || 'https://api.beatapi.io').replace(/\/+$/, '');

    for (let i = 0; i < items.length; i++) {
      const op = this.getNodeParameter('operation', i) as string;
      const wait = this.getNodeParameter('waitUntilDone', i) as boolean;

      let taskId: string;
      let latest: IDataObject;

      if (op === 'getTask') {
        taskId = this.getNodeParameter('taskId', i) as string;
        const res = (await this.helpers.httpRequestWithAuthentication.call(this, 'beatApiApi', {
          method: 'GET',
          url: `${baseUrl}/v1/tasks/${encodeURIComponent(taskId)}`,
          json: true,
        })) as IDataObject;
        latest = (res.data as IDataObject) ?? res;
      } else {
        const body: IDataObject = {
          model: this.getNodeParameter('model', i) as string,
          prompt: this.getNodeParameter('prompt', i) as string,
          resolution: this.getNodeParameter('resolution', i) as string,
          aspect_ratio: this.getNodeParameter('aspectRatio', i) as string,
        };
        const rawImgs = (this.getNodeParameter('imageUrls', i) as string).trim();
        if (rawImgs) {
          body.images = rawImgs.split(',').map((u) => u.trim()).filter(Boolean);
        }
        
        
        

        const created = (await this.helpers.httpRequestWithAuthentication.call(this, 'beatApiApi', {
          method: 'POST',
          url: `${baseUrl}/v1/images/tasks`,
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body,
          json: true,
        })) as IDataObject;
        latest = (created.data as IDataObject) ?? created;
        taskId = String(latest.id);
      }

      if (wait) {
        const deadline = Date.now() + 600_000;
        while (
          latest.status !== 'succeeded' &&
          latest.status !== 'failed' &&
          latest.status !== 'canceled' &&
          Date.now() < deadline
        ) {
          const waitSec = Math.max(4, Math.min(15, Number(latest.poll_after_seconds) || 6));
          await new Promise((r) => setTimeout(r, waitSec * 1000));
          const polled = (await this.helpers.httpRequestWithAuthentication.call(this, 'beatApiApi', {
            method: 'GET',
            url: `${baseUrl}/v1/tasks/${encodeURIComponent(taskId)}`,
            json: true,
          })) as IDataObject;
          latest = (polled.data as IDataObject) ?? polled;
        }
      }

      out.push({ json: latest, pairedItem: { item: i } });
    }

    return [out];
  }
}
