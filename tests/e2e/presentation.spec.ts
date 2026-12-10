import {test,expect} from '@playwright/test';
test('identificación sencilla: opcional en boleta pequeña y obligatoria sobre S/700',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await page.goto('/');await page.getByRole('button',{name:'Admin Ver el negocio'}).click();
 await page.getByRole('navigation').getByRole('button',{name:/^Cobrar/}).click();await page.getByRole('button',{name:'Cobrar cuenta',exact:true}).click();
 await expect(page.getByLabel('Tipo de identificación')).toHaveValue('0');await expect(page.getByLabel('DNI',{exact:true})).toHaveCount(0);
 await page.getByLabel('Tipo de identificación').selectOption('1');await expect(page.getByLabel('DNI',{exact:true})).toBeVisible();
 await page.getByLabel('Tipo de identificación').selectOption('0');await page.getByRole('button',{name:'Cerrar ventana'}).click();
 await page.getByRole('button',{name:'Productos',exact:true}).click();await page.getByRole('button',{name:'Editar Arroz chaufa',exact:true}).click();
 await page.getByLabel('Precio (S/)').fill('700.01');await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
 await page.getByRole('button',{name:'Mesas y pedidos',exact:true}).click();await page.getByRole('button',{name:/Disponible.*Mesa 01/}).click();
 await page.getByRole('button',{name:'Agregar Arroz chaufa',exact:true}).click();await page.getByRole('button',{name:'Enviar comanda',exact:true}).click();
 await page.getByRole('navigation').getByRole('button',{name:/^Cobrar/}).click();await page.getByRole('button',{name:/Mesa 01,/}).click();await page.getByRole('button',{name:'Cobrar cuenta',exact:true}).click();
 await page.getByRole('button',{name:'Yape',exact:true}).click();await page.getByLabel('Confirmo que recibí').check();
 await expect(page.getByLabel('Tipo de identificación')).toHaveValue('1');await expect(page.getByLabel('Tipo de identificación').locator('option[value="0"]')).toHaveCount(0);
 const submit=page.getByRole('button',{name:'Registrar cobro y emitir',exact:true});await expect(submit).toBeDisabled();
 await page.getByLabel('DNI',{exact:true}).fill('0');await page.getByLabel('Nombres y apellidos').fill('Cliente de prueba');await expect(submit).toBeDisabled();
 await page.getByLabel('DNI',{exact:true}).fill('12345678');await expect(submit).toBeEnabled();
 await page.getByRole('button',{name:'Factura',exact:true}).click();await expect(submit).toBeDisabled();await page.getByRole('button',{name:'Boleta',exact:true}).click();await expect(page.getByLabel('Tipo de identificación')).toHaveValue('1');
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'docs/screenshots/boleta-documento-obligatorio.png',fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByLabel('DNI',{exact:true}).fill('12345678');await page.getByLabel('Nombres y apellidos').fill('Cliente de prueba');await submit.click();await expect(page.getByText('Aceptación simulada',{exact:true})).toBeVisible();
});
test('caja: S/42, vuelto S/8, cobro único y comprobante MOCK',async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await page.goto('/');await page.getByRole('button',{name:'Caja Cobrar cuentas'}).click();
 await expect(page.getByRole('heading',{name:'Listos para cobrar.'})).toBeVisible();
 await page.screenshot({path:'docs/screenshots/caja-desktop.png',fullPage:true});
 await page.getByRole('button',{name:'Cobrar cuenta',exact:true}).click();
 await page.getByLabel('Efectivo recibido (S/)').fill('50');await expect(page.locator('.cash-input strong')).toHaveText(/8.00/);
 await page.getByLabel('Confirmo que recibí').check();await page.getByRole('button',{name:'Registrar cobro y emitir',exact:true}).click();
 await expect(page.getByText('Aceptación simulada',{exact:true})).toBeVisible();await expect(page.getByText('Pago registrado',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Cerrar ventana'}).click();await expect(page.locator('.account-card')).toHaveCount(2);
 await page.getByRole('button',{name:'Ventas y comprobantes',exact:true}).click();await expect(page.locator('.sales-table')).toBeVisible();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Excel',exact:true}).click();expect((await download).suggestedFilename()).toContain('.xlsx');
});
test('mozo móvil 360px: pedido de S/42 sin desbordamiento',async({page})=>{
 await page.setViewportSize({width:360,height:800});await page.goto('/');await page.getByRole('button',{name:'Mozo Tomar pedidos'}).click();
 await page.getByRole('button',{name:/Disponible.*Mesa 01/}).click();
 await page.getByRole('button',{name:'Agregar Arroz chaufa',exact:true}).click();await page.getByRole('button',{name:'Agregar Arroz chaufa',exact:true}).click();
 await page.getByRole('button',{name:'Agregar Sopa de pollo',exact:true}).click();await page.getByRole('button',{name:'Gaseosas',exact:false}).click();await page.getByRole('button',{name:'Agregar Coca Cola 600 ml',exact:true}).click();
 await expect(page.locator('.cart-mobile-toggle')).toContainText('42.00');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'docs/screenshots/mozo-mobile.png',fullPage:true});await page.getByRole('button',{name:'Enviar comanda',exact:true}).click();await expect(page.getByRole('heading',{name:'Cada mesa, bien atendida.'})).toBeVisible();
});
test('administración muestra las tres sedes y alertas',async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await page.goto('/');await page.getByRole('button',{name:'Admin Ver el negocio'}).click();await expect(page.locator('.branch-card')).toHaveCount(3);await page.screenshot({path:'docs/screenshots/admin-desktop.png',fullPage:true});
 await page.getByRole('button',{name:'Ver alertas tributarias'}).click();await expect(page.getByRole('heading',{name:'Ventas y comprobantes.'})).toBeVisible();
});
test('comanda del mozo llega a caja al cambiar perfil sin recargar; admin puede salir',async({page})=>{
 await page.setViewportSize({width:1280,height:720});await page.goto('/');
 await page.getByRole('button',{name:'Mozo Tomar pedidos'}).click();
 await page.getByRole('button',{name:/Disponible.*Mesa 01/}).click();
 await page.getByRole('button',{name:'Agregar Arroz chaufa',exact:true}).click();
 await page.getByRole('button',{name:'Enviar comanda',exact:true}).click();
 await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();
 await page.getByRole('button',{name:'Caja Cobrar cuentas'}).click();
 const account=page.getByRole('button',{name:/Mesa 01,/});await expect(account).toBeVisible();await account.click();
 await expect(page.locator('.order-panel')).toContainText('Arroz chaufa');
 await page.getByRole('button',{name:'Cobrar cuenta',exact:true}).click();
 for(const method of ['Yape','Plin']){
  const button=page.getByRole('button',{name:method,exact:true});await button.click();
  await expect(button.locator('img')).toBeVisible();
  expect(await button.locator('img').evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
 }
 await page.screenshot({path:'docs/screenshots/pagos-legibles.png',fullPage:true});
 await page.getByLabel('Confirmo que recibí').check();
 await page.getByRole('button',{name:'Registrar cobro y emitir',exact:true}).click();
 await expect(page.getByText('Pago registrado',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Cerrar ventana'}).click();await expect(account).toHaveCount(0);
 await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();
 await page.getByRole('button',{name:'Admin Ver el negocio'}).click();
 await expect(page.locator('.branch-card')).toHaveCount(3);
 await expect(page.getByLabel('Sede activa').locator('option')).toHaveText(['Huaylas','Fatima','Tupac']);
 await page.screenshot({path:'docs/screenshots/admin-legible.png',fullPage:true});
 await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();
 await expect(page.getByRole('button',{name:'Admin Ver el negocio'})).toBeVisible();
});
