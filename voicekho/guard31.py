"""Stage B parts can be taken by more than one run (31/12): before a part starts, look at this workflow's other runs.
If another job on the same part finished well, or is running (phase 2: running and started first), skip this part.
Reads job names and states only."""
import json, os, sys, time, urllib.request

def get(url):
    for k in range(6):  # GitHub gave a 502 once (01/01 04:50Z): retry before giving up
        try:
            r = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + os.environ['GH_TOKEN'], 'Accept': 'application/vnd.github+json'})
            return json.load(urllib.request.urlopen(r, timeout=60))
        except Exception as e:
            print('guard retry', k, str(e)[:100]); time.sleep(10 * (k + 1))
    raise SystemExit('guard: GitHub API unreachable')

def long_job(j):
    # a job that only skipped also ends green; real work takes well over 15 minutes
    from datetime import datetime
    t = lambda x: datetime.strptime(x, '%Y-%m-%dT%H:%M:%SZ')
    return bool(j.get('started_at') and j.get('completed_at')) and (t(j['completed_at']) - t(j['started_at'])).total_seconds() > 900

def main():
    phase, p, n = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    repo, me_run, runner = os.environ['GITHUB_REPOSITORY'], int(os.environ['GITHUB_RUN_ID']), os.environ.get('RUNNER_NAME', '')
    api = 'https://api.github.com/repos/' + repo
    name = 'work (%d, %d)' % (p, n)
    runs = get(api + '/actions/workflows/voicekho-sua31.yml/runs?per_page=60')['workflow_runs']
    # av 19.2.0 came out 01/01 00:36Z and broke every job that installed it (clips not made, job still green):
    # a job counts only if it started before that, or if its run came after the fix
    CUT, FIX = '2027-01-01T00:32:00Z', '2027-01-01T03:13:00Z'
    # runs made before FIX are all over now (B1, B2 cancelled 01/01 05:20Z); the parts they did well, checked in their logs:
    OLD_GOOD = set(range(42)) | set(range(100, 110))
    if phase and p in OLD_GOOD:
        print('part %d of %d -> skip (done before 01/01 03:13Z)' % (p, n)); open(os.environ['GITHUB_ENV'], 'a').write('SKIP=1\n'); return
    mine, others = None, []
    for r in runs:
        if r['created_at'] < FIX: continue   # smaller pages: GitHub gave 502 on 100-job pages (01/01)
        for pg in range(1, 7):
            js = get(api + '/actions/runs/%d/jobs?per_page=50&page=%d' % (r['id'], pg))['jobs']
            for j in js:
                if j['name'] != name: continue
                if r['id'] == me_run:
                    if j.get('runner_name') == runner or mine is None: mine = j
                elif (j.get('started_at') or 'z') < CUT or r['created_at'] >= FIX: others.append(j)
            if len(js) < 50: break
    skip = ''
    for j in others:
        if j['status'] == 'completed' and j['conclusion'] == 'success' and long_job(j): skip = 'done in run %s' % j['run_id']; break
        if j['status'] == 'in_progress':
            if mine is None or ((j.get('started_at') or ''), j['id']) < ((mine.get('started_at') or 'z'), mine['id']):
                skip = 'running in run %s' % j['run_id']; break
    print('part', p, 'of', n, '->', 'skip (' + skip + ')' if skip else 'go')
    if skip:
        with open(os.environ['GITHUB_ENV'], 'a') as f: f.write('SKIP=1\n')

if __name__ == '__main__': main()
