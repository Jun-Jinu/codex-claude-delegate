"""Run one local capture on a private Windows desktop, bound to a kill-on-close job."""
import ctypes as c
from ctypes import wintypes as w
import subprocess
import uuid

class Startup(c.Structure):
    _fields_ = [('cb',w.DWORD),('reserved',w.LPWSTR),('desktop',w.LPWSTR),('title',w.LPWSTR),
                ('values',w.DWORD*8),('show',w.WORD),('length',w.WORD),('buffer',c.c_void_p),
                ('stdin',w.HANDLE),('stdout',w.HANDLE),('stderr',w.HANDLE)]

class Process(c.Structure):
    _fields_ = [('process',w.HANDLE),('thread',w.HANDLE),('pid',w.DWORD),('tid',w.DWORD)]

class Limits(c.Structure):
    _fields_ = [('times',c.c_int64*2),('flags',w.DWORD),('minimum',c.c_size_t),('maximum',c.c_size_t),
                ('active',w.DWORD),('affinity',c.c_size_t),('priority',w.DWORD),('schedule',w.DWORD),
                ('io',c.c_uint64*6),('memory',c.c_size_t*4)]

def isolated(args,cwd,env,seconds):
    kernel=c.WinDLL('kernel32',use_last_error=True)
    user=c.WinDLL('user32',use_last_error=True)
    user.CreateDesktopW.restype=kernel.CreateJobObjectW.restype=w.HANDLE
    def check(ok):
        if not ok:
            raise c.WinError(c.get_last_error())
    si=Startup(cb=c.sizeof(Startup),desktop='FolioDesign-'+uuid.uuid4().hex)
    pi=Process()
    desk=w.HANDLE(user.CreateDesktopW(si.desktop,None,None,0,0x10000000,None))
    check(desk)
    job=w.HANDLE(kernel.CreateJobObjectW(None,None))
    try:
        check(job)
        limits=Limits(flags=0x2000)
        check(kernel.SetInformationJobObject(job,9,c.byref(limits),c.sizeof(limits)))
        block=c.create_unicode_buffer(''.join(k+'='+v+'\0' for k,v in sorted(env.items())))
        cmd=c.create_unicode_buffer(subprocess.list2cmdline(args))
        check(kernel.CreateProcessW(args[0],cmd,None,None,False,0x08000404,block,str(cwd),c.byref(si),c.byref(pi)))
        handle=w.HANDLE(pi.process)
        if not kernel.AssignProcessToJobObject(job,handle):
            kernel.TerminateProcess(handle,1)
            check(False)
        check(kernel.ResumeThread(w.HANDLE(pi.thread))!=-1)
        if kernel.WaitForSingleObject(handle,seconds*1000)!=0:
            raise TimeoutError('Capture timed out')
        result=w.DWORD()
        check(kernel.GetExitCodeProcess(handle,c.byref(result)))
        return result.value
    finally:
        if job:
            kernel.TerminateJobObject(job,1)
            kernel.CloseHandle(job)
        if pi.process:
            kernel.WaitForSingleObject(w.HANDLE(pi.process),3000)
            kernel.CloseHandle(w.HANDLE(pi.thread))
            kernel.CloseHandle(w.HANDLE(pi.process))
        user.CloseDesktop(desk)
