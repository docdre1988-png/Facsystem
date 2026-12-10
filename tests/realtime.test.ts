import {afterEach,expect,it,vi} from 'vitest';
import {refreshScheduler,liveTables} from '../src/lib/realtime';
afterEach(()=>vi.useRealTimers());
it('agrupa ráfagas y vuelve a consultar si llegan cambios durante una lectura',async()=>{
 vi.useFakeTimers();let release!:()=>void;
 const refresh=vi.fn().mockImplementationOnce(()=>new Promise<void>(r=>{release=r;})).mockResolvedValue(undefined);
 const queue=refreshScheduler(refresh,vi.fn());
 for(let i=0;i<40;i++)queue.trigger();
 await vi.advanceTimersByTimeAsync(120);expect(refresh).toHaveBeenCalledTimes(1);
 for(let i=0;i<40;i++)queue.trigger();
 await vi.advanceTimersByTimeAsync(500);expect(refresh).toHaveBeenCalledTimes(1);
 release();await vi.advanceTimersByTimeAsync(120);expect(refresh).toHaveBeenCalledTimes(2);queue.stop();
});
it('continúa tras fallos y cancela consultas pendientes al cerrar sesión',async()=>{
 vi.useFakeTimers();const error=vi.fn();const refresh=vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
 const queue=refreshScheduler(refresh,error);queue.trigger();await vi.advanceTimersByTimeAsync(120);expect(error).toHaveBeenCalledTimes(1);
 queue.trigger();await vi.advanceTimersByTimeAsync(120);expect(refresh).toHaveBeenCalledTimes(2);
 queue.trigger();queue.stop();await vi.advanceTimersByTimeAsync(1000);expect(refresh).toHaveBeenCalledTimes(2);
});
it('incluye ventas, pagos, turnos y catálogo además de pedidos y comprobantes',()=>{
 for(const table of ['orders','order_items','sales','payments','cash_shifts','fiscal_documents','products'])expect(liveTables).toContain(table);
});
