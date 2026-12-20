import { parseArgs } from 'node:util'
import { createApp } from './app.js'

const { values } = parseArgs({ options: { port: { type: 'string', default: '8000' } } })
const app = await createApp()
app.enableShutdownHooks()
await app.listen(Number(values.port), '127.0.0.1')
console.log('Pika API listening at', await app.getUrl())
