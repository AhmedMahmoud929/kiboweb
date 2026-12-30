'use client';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { TalkRow } from '@/lib/contract';
import { reportName, reportOf } from '@/lib/core/report';
import { Icon } from '../icon';
import { useShell } from '../shell';

/** Takes the whole result along: what was said, the feedback and the ideal conversation. */
export function Report({ talk, waits }: { talk: TalkRow; /** The ideal conversation is still being written, so it is not in the report yet. */ waits: boolean }) {
  const { toast } = useShell();
  const note = waits ? ' The ideal conversation is still being written and is not in it.' : '';
  const copy = () => navigator.clipboard.writeText(reportOf(talk)).then(() => toast(`Report copied.${note}`), () => toast('The report couldn’t be copied. Save it as a file instead.'));
  const save = () => {
    const url = URL.createObjectURL(new Blob([reportOf(talk)], { type: 'text/markdown;charset=utf-8' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: reportName(talk) });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast(`Report saved to your downloads.${note}`);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button type="button" variant="ghost" aria-label="Report"><Icon name="file" /><span className="t">Report</span></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void copy()}><Icon name="copy" />Copy it, for another AI</DropdownMenuItem>
        <DropdownMenuItem onSelect={save}><Icon name="save" />Save it as a file</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
