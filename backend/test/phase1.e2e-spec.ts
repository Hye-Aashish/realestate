import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Phase 1 E2E Verification', () => {
  let app: INestApplication;
  let headOfficeToken: string;
  let siteManagerToken: string;
  let salesToken: string;
  let contractorToken: string;
  let salesUserId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('logs in Head Office, Site Manager, and Sales Executive', async () => {
    const hoRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'headoffice@shyamgroup.com', password: 'Password@123' })
      .expect(201);
    headOfficeToken = hoRes.body.accessToken;
    expect(hoRes.body.user.roleCode).toBe('HEAD_OFFICE');

    const smRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sitemanager@shyamgroup.com', password: 'Password@123' })
      .expect(201);
    siteManagerToken = smRes.body.accessToken;
    expect(smRes.body.user.roleCode).toBe('SITE_MANAGER');

    const seRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sales1@shyamgroup.com', password: 'Password@123' })
      .expect(201);
    salesToken = seRes.body.accessToken;
    salesUserId = seRes.body.user.id;
    expect(seRes.body.user.roleCode).toBe('SALES_EXECUTIVE');

    const ctRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'contractor@shyamgroup.com', password: 'Password@123' })
      .expect(201);
    contractorToken = ctRes.body.accessToken;
    expect(ctRes.body.user.roleCode).toBe('CONTRACTOR');
  });

  it('enforces multi-site visibility: Head Office sees 15 sites, Site Manager sees 2 sites', async () => {
    const hoProj = await request(app.getHttpServer())
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .expect(200);
    expect(hoProj.body.length).toBeGreaterThanOrEqual(15);

    const smProj = await request(app.getHttpServer())
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${siteManagerToken}`)
      .expect(200);
    expect(smProj.body.length).toBe(2);

    // Site Manager cannot inspect an unassigned 15th project
    const unassignedProject = hoProj.body.find(
      (p: any) => !smProj.body.some((sp: any) => sp.id === p.id),
    );
    await request(app.getHttpServer())
      .get(`/api/v1/projects/${unassignedProject.id}`)
      .set('Authorization', `Bearer ${siteManagerToken}`)
      .expect(403);
  });

  it('detects Cross-Site Customer History for seeded repeat visitor Rajeshbhai Patel', async () => {
    const lookupRes = await request(app.getHttpServer())
      .get('/api/v1/crm/customers/lookup?phone=9825011223')
      .set('Authorization', `Bearer ${salesToken}`)
      .expect(200);

    expect(lookupRes.body.found).toBe(true);
    expect(lookupRes.body.customer.customerCode).toBe('SG-CUST-00001');
    expect(lookupRes.body.customer.totalProjectsInquired).toBe(2);
    expect(lookupRes.body.customer.totalSiteVisits).toBe(1);
    expect(lookupRes.body.customer.lastAttendedBy).toBe('Priya Shah');
  });

  it('prevents duplicate active lead on same project and returns Employee Panel summary', async () => {
    const smProj = await request(app.getHttpServer())
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${siteManagerToken}`)
      .expect(200);
    const site1Id = smProj.body[0].id;

    // Submitting Rajeshbhai Patel again on Site 1 should detect duplicate!
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/crm/leads')
      .set('Authorization', `Bearer ${siteManagerToken}`)
      .send({
        fullName: 'Rajeshbhai Patel',
        phone: '09825011223',
        projectId: site1Id,
        sourceCode: 'WALK_IN',
      })
      .expect(201);

    expect(dupRes.body.duplicateDetected).toBe(true);

    // Employee Panel returns leads, overdue follow-ups, and tasks
    const panelRes = await request(app.getHttpServer())
      .get('/api/v1/pipeline/employee-panel')
      .set('Authorization', `Bearer ${salesToken}`)
      .expect(200);

    expect(panelRes.body.counts.myLeads).toBeGreaterThanOrEqual(1);
    expect(panelRes.body.counts.overdueFollowUps).toBeGreaterThanOrEqual(1);
  });

  it('supports creating, reordering, editing, and deleting dynamic pipeline stages', async () => {
    const initialRes = await request(app.getHttpServer())
      .get('/api/v1/pipeline/stages')
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .expect(200);
    // Clean up if any stale test stage remained from an interrupted run
    for (const s of initialRes.body) {
      if (['LOAN_PRE_APPROVAL', 'BANK_VERIFICATION'].includes(s.code)) {
        await request(app.getHttpServer())
          .delete(`/api/v1/pipeline/stages/${s.id}`)
          .set('Authorization', `Bearer ${headOfficeToken}`);
      }
    }

    const cleanRes = await request(app.getHttpServer())
      .get('/api/v1/pipeline/stages')
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .expect(200);
    const initialCount = cleanRes.body.length;
    expect(initialCount).toBeGreaterThanOrEqual(11);

    // Create a custom stage at position #2
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/pipeline/stages')
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .send({ name: 'Loan Pre-Approval', order: 2, color: '#25537B' })
      .expect(201);
    const created = createRes.body.find((s: any) => s.name === 'Loan Pre-Approval');
    expect(created).toBeDefined();
    expect(created.order).toBe(2);

    // Edit stage name and move to position #3
    const patchRes = await request(app.getHttpServer())
      .patch(`/api/v1/pipeline/stages/${created.id}`)
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .send({ name: 'Bank Verification', order: 3 })
      .expect(200);
    const updated = patchRes.body.find((s: any) => s.id === created.id);
    expect(updated.name).toBe('Bank Verification');
    expect(updated.order).toBe(3);

    // Delete the custom stage cleanly
    const delRes = await request(app.getHttpServer())
      .delete(`/api/v1/pipeline/stages/${created.id}`)
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .expect(200);
    expect(delRes.body.length).toBe(initialCount);
  }, 20000);

  it('returns demo accounts, lead detail history, and allows logging discussions', async () => {
    const accountsRes = await request(app.getHttpServer())
      .get('/api/v1/auth/demo-accounts')
      .expect(200);
    expect(accountsRes.body.length).toBeGreaterThanOrEqual(8);

    const leadsRes = await request(app.getHttpServer())
      .get('/api/v1/crm/leads')
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .expect(200);
    expect(leadsRes.body.length).toBeGreaterThanOrEqual(12);

    const seLeadsRes = await request(app.getHttpServer())
      .get('/api/v1/crm/leads')
      .set('Authorization', `Bearer ${salesToken}`)
      .expect(200);
    const salesLead =
      seLeadsRes.body.find((l: any) => l.assignedTo?.id === salesUserId) || leadsRes.body[0];
    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/crm/leads/${salesLead.id}`)
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .expect(200);
    expect(detailRes.body.lead.id).toBe(salesLead.id);

    const noteRes = await request(app.getHttpServer())
      .post(`/api/v1/crm/leads/${salesLead.id}/interactions`)
      .set('Authorization', `Bearer ${salesToken}`)
      .send({
        channel: 'CALL',
        outcome: 'CONNECTED',
        summary: 'E2E discussion note verified',
      })
      .expect(201);
    expect(noteRes.body.summary).toBe('E2E discussion note verified');
  }, 15000);

  it('returns dashboards, bookings, segments, reports, support tickets, and construction progress', async () => {
    const [dash, bks, seg, rep, tkt, con] = await Promise.all([
      request(app.getHttpServer())
        .get('/api/v1/operations/dashboards')
        .set('Authorization', `Bearer ${headOfficeToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/bookings')
        .set('Authorization', `Bearer ${headOfficeToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/operations/segments?unitType=3BHK')
        .set('Authorization', `Bearer ${headOfficeToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/operations/reports')
        .set('Authorization', `Bearer ${headOfficeToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/operations/tickets')
        .set('Authorization', `Bearer ${headOfficeToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/operations/construction')
        .set('Authorization', `Bearer ${headOfficeToken}`)
        .expect(200),
    ]);

    expect(dash.body.overall.totalSites).toBeGreaterThanOrEqual(15);
    expect(dash.body.overall.totalBookings).toBeGreaterThanOrEqual(1);
    expect(dash.body.overall.totalCollected).toBeUndefined();
    expect(dash.body.overall.totalDealValue).toBeUndefined();
    expect(dash.body.siteWise[0].revenue).toBeUndefined();
    expect(dash.body.siteWise[0].collected).toBeUndefined();
    expect(bks.body.length).toBeGreaterThanOrEqual(1);
    expect(bks.body[0].paidAmount).toBeUndefined();
    expect(seg.body.totalMatched).toBeGreaterThanOrEqual(1);
    expect(rep.body.funnelReport.length).toBeGreaterThanOrEqual(10);
    expect(tkt.body.length).toBeGreaterThanOrEqual(3);
    expect(con.body.projectProgress.length).toBeGreaterThanOrEqual(15);

    // Verify CSV export route does NOT collide with leads/:id, customers list, Customer 360 bookings/tickets, and site-filtered reports
    const [csvRes, custRes, projRes] = await Promise.all([
      request(app.getHttpServer())
        .get('/api/v1/crm/leads/export')
        .set('Authorization', `Bearer ${headOfficeToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/crm/customers')
        .set('Authorization', `Bearer ${headOfficeToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/projects')
        .set('Authorization', `Bearer ${headOfficeToken}`)
        .expect(200),
    ]);
    expect(csvRes.text).toContain('LeadCode,CustomerCode');
    expect(custRes.body.length).toBeGreaterThanOrEqual(5);

    const firstCust = custRes.body[0];
    const c360 = await request(app.getHttpServer())
      .get(`/api/v1/crm/customers/${firstCust.id}/360`)
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .expect(200);
    expect(Array.isArray(c360.body.bookings)).toBe(true);
    expect(Array.isArray(c360.body.supportTickets)).toBe(true);

    const site1Id = projRes.body[0].id;
    const siteReport = await request(app.getHttpServer())
      .get(`/api/v1/operations/reports?projectId=${site1Id}`)
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .expect(200);
    expect(siteReport.body.siteWiseReport.length).toBe(1);
  }, 25000);

  it('enforces RBAC isolation for Contractor, Sales Executive stage edits, and Sample Excel download', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pipeline/stages')
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ name: 'Unauthorized Stage', order: 12 })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/crm/leads')
      .set('Authorization', `Bearer ${contractorToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/operations/dashboards')
      .set('Authorization', `Bearer ${contractorToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/bookings')
      .set('Authorization', `Bearer ${contractorToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/operations/construction')
      .set('Authorization', `Bearer ${contractorToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/projects/units/sample-excel?propertyType=INDUSTRIAL')
      .set('Authorization', `Bearer ${headOfficeToken}`)
      .expect(200);
  }, 15000);
});
