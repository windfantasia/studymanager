import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const password = () => randomBytes(18).toString('base64url')
try {
  writeFileSync('.env', [
    'LOCAL_HTTP=1',
    'PARENT_PASSWORD=' + password(),
    'CHILD_PASSWORD=' + password(),
    ''
  ].join('\n'), {flag: 'wx', mode: 0o600})
  console.log('로컬 계정을 만들었습니다. 비밀번호는 .env에서 확인하세요.')
} catch (error) {
  if (error.code !== 'EEXIST') throw error
  console.log('기존 .env 파일을 유지했습니다.')
}
