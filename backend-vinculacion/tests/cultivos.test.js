const cultivosRouter = require('../routes/cultivos');
const { validationResult } = require('express-validator');
const { crearCultivo, actualizarCultivo } = require('../controllers/cultivoController');
const { validateCultivo } = require('../middleware/validation');
const { Cultivo, Lote, Registro } = require('../models');
const {
	calculatePolygonAreaSquareMeters,
	convertSquareMetersToArea,
	convertAreaToSquareMeters,
} = require('../utils/geoSpatial');

describe('routes/cultivos.js', () => {
	test('exports an express router', () => {
		expect(typeof cultivosRouter.use).toBe('function');
	});
});

describe('Cultivos area calculation and unit conversion', () => {
	const lotePolygon = {
		type: 'Feature',
		geometry: {
			type: 'Polygon',
			coordinates: [
				[
					[-80.389, -1.158],
					[-80.388, -1.158],
					[-80.388, -1.159],
					[-80.389, -1.159],
					[-80.389, -1.158],
				],
			],
		},
	};

	let req;
	let res;

	beforeEach(() => {
		req = {
			usuario: {
				id: 1,
				nombre: 'Elkin Cantos',
				tipo: 'trabajador',
				area: 'cultivos',
				fincaId: 1,
			},
			params: {},
			body: {},
		};
		res = {
			status: jest.fn().mockReturnThis(),
			json: jest.fn(),
		};
		jest.clearAllMocks();
	});

	test('calculates polygon area in m2 and converts consistently between metros, hectareas and kilometros', () => {
		const areaM2 = calculatePolygonAreaSquareMeters(lotePolygon);
		expect(areaM2).toBeGreaterThan(10000);
		expect(areaM2).toBeLessThan(15000);

		const enMetros = convertSquareMetersToArea(areaM2, 'metros');
		const enHectareas = convertSquareMetersToArea(areaM2, 'hectareas');
		const enKilometros = convertSquareMetersToArea(areaM2, 'kilometros');

		expect(enHectareas).toBeCloseTo(enMetros / 10000, 3);
		expect(enKilometros).toBeCloseTo(enMetros / 1000000, 5);
		expect(convertAreaToSquareMeters(enKilometros, 'kilometros')).toBeCloseTo(areaM2, -1);
	});

	test('crearCultivo autocompleta el area desde la geometria del lote y evita valores incoherentes', async () => {
		const expectedM2 = calculatePolygonAreaSquareMeters(lotePolygon);
		const expectedHa = convertSquareMetersToArea(expectedM2, 'hectareas');

		req.body = {
			nombre: 'Cacao Nacional',
			tipo: 'frutal',
			area: 9999,
			unidad: 'hectareas',
			ubicacion: 'Lote 1',
			loteId: 5,
			fechaSiembra: '2026-01-10',
			estado: 'siembra',
		};

		jest.spyOn(Lote, 'findOne').mockResolvedValue({
			id: 5,
			nombre: 'Lote Cacao 1',
			tipo: 'agricultura',
			fincaId: 1,
			geometria: lotePolygon,
		});
		jest.spyOn(Cultivo, 'findOne').mockResolvedValue(null);
		jest.spyOn(Cultivo, 'create').mockImplementation((data) => Promise.resolve({ id: 20, ...data }));
		jest.spyOn(Registro, 'create').mockResolvedValue({});

		await crearCultivo(req, res);

		expect(res.status).toHaveBeenCalledWith(201);
		expect(Cultivo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				area: expectedHa,
				unidad: 'hectareas',
				loteId: 5,
			})
		);
	});

	test('actualizarCultivo convierte el area al cambiar solo la unidad manteniendo la superficie del lote', async () => {
		const expectedM2 = calculatePolygonAreaSquareMeters(lotePolygon);
		const expectedHa = convertSquareMetersToArea(expectedM2, 'hectareas');
		const expectedKm2 = convertSquareMetersToArea(expectedM2, 'kilometros');

		const mockCultivo = {
			id: 20,
			nombre: 'Cacao Nacional',
			tipo: 'frutal',
			area: expectedHa,
			unidad: 'hectareas',
			ubicacion: 'Lote 1',
			loteId: 5,
			fincaId: 1,
			update: jest.fn().mockImplementation(function (data) {
				Object.assign(this, data);
				return Promise.resolve(this);
			}),
			reload: jest.fn().mockResolvedValue(true),
		};

		jest.spyOn(Cultivo, 'findOne').mockResolvedValue(mockCultivo);
		jest.spyOn(Lote, 'findOne').mockResolvedValue({
			id: 5,
			nombre: 'Lote Cacao 1',
			tipo: 'agricultura',
			fincaId: 1,
			geometria: lotePolygon,
		});
		jest.spyOn(Registro, 'create').mockResolvedValue({});

		req.params = { id: 20 };
		req.body = {
			nombre: 'Cacao Nacional',
			tipo: 'frutal',
			area: expectedHa,
			unidad: 'kilometros',
			ubicacion: 'Lote 1',
			loteId: 5,
			fechaSiembra: '2026-01-10',
		};

		await actualizarCultivo(req, res);

		expect(res.status).toHaveBeenCalledWith(200);
		expect(mockCultivo.update).toHaveBeenCalledWith(
			expect.objectContaining({
				unidad: 'kilometros',
				area: expectedKm2,
			})
		);
	});

	test('validateCultivo acepta kilometros y areas pequenas positivas', async () => {
		const mockReq = {
			body: {
				nombre: 'Banano',
				tipo: 'frutal',
				area: 0.0025,
				unidad: 'kilometros',
				ubicacion: 'Lote Norte',
				loteId: 1,
				fechaSiembra: '2026-01-10',
			},
		};

		for (const validator of validateCultivo) {
			await validator.run(mockReq);
		}

		const result = validationResult(mockReq);
		expect(result.isEmpty()).toBe(true);
	});
});
