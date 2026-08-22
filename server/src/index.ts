import express from 'express'
import cors from 'cors'
import { config, createLlmClient, resolveLlmSettings } from './config.js'
import './db/migrate.js'
import { authRouter, usersRouter } from './routes/auth.js'
import { classesRouter } from './routes/classes.js'
import { settingsRouter } from './routes/settings.js'
import { createStudentsRouter } from './routes/students.js'
import { surveyRouter } from './routes/survey.js'

const pipelineDeps = {
  getLlm: () => createLlmClient(),
}

const app = express()
app.use(cors())
app.use(express.json({ limit: '2mb' }))

app.get('/api/health', (_req, res) => {
  const ai = resolveLlmSettings()
  res.json({
    ok: true,
    data: {
      service: 'wenjuan-server',
      time: new Date().toISOString(),
      ai: ai.mode,
      aiModel: ai.mode === 'live' ? ai.model : null,
    },
  })
})

app.use('/api/auth', authRouter)
app.use('/api/users', usersRouter)
app.use('/api/classes', classesRouter)
app.use('/api', settingsRouter)
app.use('/api', surveyRouter)
app.use('/api', createStudentsRouter(pipelineDeps))

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error(err)
    res.status(500).json({
      ok: false,
      error: { code: 'INTERNAL', message: err.message || '服务器错误' },
    })
  },
)

app.listen(config.port, config.host, () => {
  const ai = resolveLlmSettings()
  console.log(`Server listening on http://${config.host}:${config.port}`)
  console.log(
    `[ai] mode=${ai.mode} source=${ai.source} model=${ai.model} base=${ai.baseUrl}`,
  )
})
