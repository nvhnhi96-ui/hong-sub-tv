"""Stage B parts can be taken by more than one run (31/12): before a part starts, look at this workflow's other runs.
If another job on the same part finished well, or is running (phase 2: running and started first), skip this part.
Reads job names and states only."""
import json, os, sys, urllib.request

def get(url):
    r = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + os.environ['GH_TOKEN'], 'Accept': 'application/vnd.github+json'})
    return json.load(urllib.request.urlopen(r, timeout=60))

def main():
    phase, p, n = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    repo, me_run, runner = os.environ['GITHUB_REPOSITORY'], int(os.environ['GITHUB_RUN_ID']), os.environ.get('RUNNER_NAME', '')
    api = 'https://api.github.com/repos/' + repo
    name = 'work (%d, %d)' % (p, n)
    runs = get(api + '/actions/workflows/voicekho-sua31.yml/runs?per_page=60')['workflow_runs']
    mine, others = None, []
    for r in runs:
        if r['created_at'] < '2026-12-31T14:00:00Z': continue          # stage B began 31/12 14:00Z
        for pg in range(1, 4):
            js = get(api + '/actions/runs/%d/jobs?per_page=100&page=%d' % (r['id'], pg))['jobs']
            for j in js:
                if j['name'] != name: continue
                if r['id'] == me_run:
                    if j.get('runner_name') == runner or mine is None: mine = j
                else: others.append(j)
            if len(js) < 100: break
    skip = ''
    for j in others:
        if j['status'] == 'completed' and j['conclusion'] == 'success': skip = 'done in run %s' % j['run_id']; break
        if j['status'] == 'in_progress':
            if mine is None or ((j.get('started_at') or ''), j['id']) < ((mine.get('started_at') or 'z'), mine['id']):
                skip = 'running in run %s' % j['run_id']; break
    print('part', p, 'of', n, '->', 'skip (' + skip + ')' if skip else 'go')
    if skip:
        with open(os.environ['GITHUB_ENV'], 'a') as f: f.write('SKIP=1\n')

if __name__ == '__main__': main()
