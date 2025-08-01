import React, { useState, useEffect, createContext, useContext } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, getDoc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, collection, query, where, getDocs } from 'firebase/firestore';

// Contexto para Firebase y autenticación
const FirebaseContext = createContext(null);

// Proveedor de Firebase para la aplicación
const FirebaseProvider = ({ children }) => {
  const [db, setDb] = useState(null);
  const [auth, setAuth] = useState(null);
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      // Inicializa Firebase con la configuración global
      const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
      const app = initializeApp(firebaseConfig);
      const firestoreDb = getFirestore(app);
      const firebaseAuth = getAuth(app);

      setDb(firestoreDb);
      setAuth(firebaseAuth);

      // Maneja el estado de autenticación
      const unsubscribe = onAuthStateChanged(firebaseAuth, async (user) => {
        if (user) {
          setUserId(user.uid);
        } else {
          // Si no hay usuario, intenta iniciar sesión con el token personalizado o anónimamente
          const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;
          try {
            if (initialAuthToken) {
              await signInWithCustomToken(firebaseAuth, initialAuthToken);
            } else {
              await signInAnonymously(firebaseAuth);
            }
          } catch (error) {
            console.error("Error signing in:", error);
            // Fallback a un ID aleatorio si el inicio de sesión anónimo también falla
            setUserId(crypto.randomUUID());
          }
        }
        setLoading(false);
      });

      return () => unsubscribe();
    } catch (error) {
      console.error("Error initializing Firebase:", error);
      setLoading(false);
    }
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <div className="text-lg font-semibold text-gray-700">Cargando aplicación...</div>
      </div>
    );
  }

  return (
    <FirebaseContext.Provider value={{ db, auth, userId }}>
      {children}
    </FirebaseContext.Provider>
  );
};

// Hook personalizado para usar Firebase
const useFirebase = () => useContext(FirebaseContext);

// Componente de modal de confirmación
const ConfirmationModal = ({ message, onConfirm, onCancel }) => {
  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-lg shadow-xl max-w-sm w-full">
        <p className="text-lg font-semibold text-gray-800 mb-6">{message}</p>
        <div className="flex justify-end space-x-4">
          <button
            onClick={onCancel}
            className="bg-gray-300 hover:bg-gray-400 text-gray-800 font-semibold py-2 px-4 rounded-lg transition duration-200 ease-in-out"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            className="bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded-lg transition duration-200 ease-in-out"
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
};

// Componente principal de la aplicación
const App = () => {
  const [view, setView] = useState('list'); // 'list', 'create', 'edit'
  const [selectedProject, setSelectedProject] = useState(null);
  const { db, userId } = useFirebase();
  const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

  // Componente de lista de proyectos
  const ProjectList = ({ setView, setSelectedProject }) => {
    const [projects, setProjects] = useState([]);
    const { db, userId } = useFirebase();
    const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
    const [loadingProjects, setLoadingProjects] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
      if (!db || !userId) return;

      const projectsCollectionRef = collection(db, `artifacts/${appId}/public/data/projects`);
      const q = query(projectsCollectionRef);

      const unsubscribe = onSnapshot(q, (snapshot) => {
        try {
          const projectsData = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
          }));
          setProjects(projectsData);
          setLoadingProjects(false);
        } catch (e) {
          console.error("Error fetching projects:", e);
          setError("Error al cargar los proyectos.");
          setLoadingProjects(false);
        }
      }, (e) => {
        console.error("Error in onSnapshot:", e);
        setError("Error de conexión en tiempo real.");
        setLoadingProjects(false);
      });

      return () => unsubscribe();
    }, [db, userId, appId]);

    if (loadingProjects) {
      return (
        <div className="flex items-center justify-center p-6">
          <div className="text-gray-600">Cargando proyectos...</div>
        </div>
      );
    }

    if (error) {
      return (
        <div className="flex items-center justify-center p-6 text-red-600">
          {error}
        </div>
      );
    }

    // Componente de barra de progreso de etapa
    const StageProgressBar = ({ currentStage }) => {
      const totalStages = 6; // Total de etapas definidas
      const stages = Array.from({ length: totalStages }, (_, i) => i + 1);

      return (
        <div className="flex items-center justify-center space-x-1">
          {stages.map((stageNum) => (
            <div
              key={stageNum}
              className={`relative w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold
                ${currentStage >= stageNum ? 'bg-green-500' : 'bg-gray-300'}`}
            >
              {currentStage >= stageNum ? (
                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
                </svg>
              ) : (
                stageNum
              )}
            </div>
          ))}
        </div>
      );
    };

    // Componente de leyenda de etapas (diagrama de flujo)
    const StageLegend = () => {
      const stageNames = {
        1: 'Necesidad',
        2: 'Datos Técnicos',
        3: 'Factibilidad',
        4: 'Evaluación',
        5: 'Test Muestra',
        6: 'Adquisición',
      };

      return (
        <div className="flex flex-wrap justify-center items-center gap-4 mb-8 p-4 bg-blue-50 rounded-lg shadow-inner">
          {Object.entries(stageNames).map(([stageNum, stageName], index, array) => (
            <React.Fragment key={stageNum}>
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
                  {stageNum}
                </div>
                <div className="mt-2 text-center text-blue-800 text-sm font-medium">
                  {stageName}
                </div>
              </div>
              {index < array.length - 1 && (
                <div className="flex items-center">
                  <svg className="w-6 h-6 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 8l4 4m0 0l-4 4m4-4H3"></path>
                  </svg>
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      );
    };


    return (
      <div className="p-6 bg-white rounded-lg shadow-md max-w-4xl mx-auto my-8">
        <h2 className="text-2xl font-bold text-gray-800 mb-6">Proyectos de Compras en el Exterior</h2>

        <StageLegend /> {/* Aquí se inserta la leyenda */}

        <div className="flex justify-between items-center mb-6">
          <button
            onClick={() => { setSelectedProject(null); setView('create'); }}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg shadow-md transition duration-200 ease-in-out transform hover:scale-105"
          >
            Crear Nuevo Proyecto
          </button>
          <div className="text-sm text-gray-500">
            ID de Usuario: <span className="font-mono bg-gray-100 p-1 rounded">{userId}</span>
          </div>
        </div>

        {projects.length === 0 ? (
          <p className="text-gray-600 text-center">No hay proyectos registrados aún. ¡Crea uno nuevo!</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full bg-white border border-gray-200 rounded-lg">
              <thead className="bg-gray-100">
                <tr>
                  <th className="py-3 px-4 text-left text-sm font-medium text-gray-600 uppercase tracking-wider rounded-tl-lg">Descripción</th>
                  <th className="py-3 px-4 text-left text-sm font-medium text-gray-600 uppercase tracking-wider">Solicitante</th>
                  <th className="py-3 px-4 text-left text-sm font-medium text-gray-600 uppercase tracking-wider">Etapa Actual</th>
                  <th className="py-3 px-4 text-left text-sm font-medium text-gray-600 uppercase tracking-wider">Avance</th> {/* Nueva columna */}
                  <th className="py-3 px-4 text-left text-sm font-medium text-gray-600 uppercase tracking-wider rounded-tr-lg">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => (
                  <tr key={project.id} className="border-b border-gray-200 last:border-b-0 hover:bg-gray-50">
                    <td className="py-3 px-4 text-sm text-gray-800">{project.descripcionProducto}</td>
                    <td className="py-3 px-4 text-sm text-gray-800">{project.solicitante}</td>
                    <td className="py-3 px-4 text-sm text-gray-800">Etapa {project.etapaActual}</td>
                    <td className="py-3 px-4 text-sm">
                      <StageProgressBar currentStage={project.etapaActual} />
                    </td>
                    <td className="py-3 px-4 text-sm">
                      <button
                        onClick={() => { setSelectedProject(project); setView('edit'); }}
                        className="bg-indigo-500 hover:bg-indigo-600 text-white font-medium py-1 px-3 rounded-lg text-xs shadow-sm transition duration-200 ease-in-out transform hover:scale-105"
                      >
                        Avanzar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  // Componente de formulario de proyecto (Crear/Editar)
  const ProjectForm = ({ project, setView }) => {
    const { db, userId } = useFirebase();
    const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
    const [formData, setFormData] = useState(project || {
      solicitante: '',
      fechaSolicitud: new Date().toISOString().split('T')[0],
      descripcionProducto: '',
      sector: '',
      cantidadProyectada: '',
      fechaEstimadaEntrega: '',
      precioLocal: '',
      etapaActual: 1,
      datosTecnicos: '',
      urlPlano: '',
      urlFichaTecnica: '',
      cantidadNecesaria: '',
      precioNacionalizado: '',
      url1: '',
      url2: '',
      url3: '',
      factibilidadFinanciera: '',
      evaluacion: '',
      // Campos compartidos entre Etapa 4 y Etapa 6
      proveedorSeleccionado: '',
      despachanteAduana: '',
      numeroFactura: '',
      fechaFactura: '',
      valorFactura: '',
      condicionVenta: '',
      condicionPago: '',
      viaTransporte: '',
      // Campos específicos
      tipoCompra: '', // Solo en Etapa 4
      obviarMuestra: false, // Solo en Etapa 4
      muestraSolicitada: false, // Solo en Etapa 5
      resultadoPrueba: '', // Solo en Etapa 5
      otInstalacion: '', // Solo en Etapa 5
      numeroUnidad: '', // Solo en Etapa 5
      numeroPedido: '', // Solo en Etapa 6
      userId: userId,
    });
    const [message, setMessage] = useState('');
    const [messageType, setMessageType] = useState(''); // 'success' or 'error'
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [confirmAction, setConfirmAction] = useState(null);

    // Listas para los selectores
    const despachantesAduana = ['Italia 2011', 'Andres Gonzalez', 'Axmat'];
    const viasTransporte = ['Aereo', 'Terrestre', 'Maritimo'];

    // Actualiza el formData cuando el proyecto cambia (para el modo edición)
    useEffect(() => {
      if (project) {
        setFormData({ ...project });
      } else {
        setFormData(prev => ({ ...prev, userId: userId }));
      }
    }, [project, userId]);

    const handleChange = (e) => {
      const { name, value, type, checked } = e.target;
      setFormData(prev => ({
        ...prev,
        [name]: type === 'checkbox' ? checked : value
      }));
    };

    const handleSubmit = async (e) => {
      e.preventDefault();
      setMessage('');
      setMessageType('');

      if (!db) {
        setMessage('Error: Base de datos no disponible.');
        setMessageType('error');
        return;
      }

      try {
        const projectsCollectionRef = collection(db, `artifacts/${appId}/public/data/projects`);
        if (project && project.id) {
          // Actualizar proyecto existente
          const projectDocRef = doc(db, `artifacts/${appId}/public/data/projects`, project.id);
          await updateDoc(projectDocRef, { ...formData, userId: userId });
          setMessage('Proyecto actualizado con éxito.');
          setMessageType('success');
        } else {
          // Crear nuevo proyecto
          await addDoc(projectsCollectionRef, { ...formData, userId: userId });
          setMessage('Proyecto creado con éxito.');
          setMessageType('success');
          setFormData({ // Reset form for new project creation
            solicitante: '',
            fechaSolicitud: new Date().toISOString().split('T')[0],
            descripcionProducto: '',
            sector: '',
            cantidadProyectada: '',
            fechaEstimadaEntrega: '',
            precioLocal: '',
            etapaActual: 1,
            datosTecnicos: '',
            urlPlano: '',
            urlFichaTecnica: '',
            cantidadNecesaria: '',
            precioNacionalizado: '',
            url1: '',
            url2: '',
            url3: '',
            factibilidadFinanciera: '',
            evaluacion: '',
            obviarMuestra: false,
            proveedorSeleccionado: '',
            despachanteAduana: '',
            numeroFactura: '',
            fechaFactura: '',
            valorFactura: '',
            condicionVenta: '',
            condicionPago: '',
            viaTransporte: '',
            tipoCompra: '',
            muestraSolicitada: false,
            resultadoPrueba: '',
            otInstalacion: '',
            numeroUnidad: '',
            numeroPedido: '',
            userId: userId,
          });
        }
        // Opcional: volver a la lista después de un breve retraso
        setTimeout(() => setView('list'), 1500);
      } catch (error) {
        console.error("Error saving project:", error);
        setMessage(`Error al guardar el proyecto: ${error.message}`);
        setMessageType('error');
      }
    };

    const handleNextStage = async () => {
      setMessage('');
      setMessageType('');
      let nextStage = formData.etapaActual + 1;

      // Lógica para obviar muestra en Etapa 4
      if (formData.etapaActual === 4 && formData.obviarMuestra) {
        nextStage = 6; // Saltar a la Etapa 6
      }

      if (formData.etapaActual < 6) { // Max stage is 6
        try {
          const projectDocRef = doc(db, `artifacts/${appId}/public/data/projects`, project.id);
          await updateDoc(projectDocRef, { etapaActual: nextStage, userId: userId });
          setFormData(prev => ({ ...prev, etapaActual: nextStage }));
          setMessage('Etapa avanzada con éxito.');
          setMessageType('success');
        } catch (error) {
          console.error("Error advancing stage:", error);
          setMessage(`Error al avanzar de etapa: ${error.message}`);
          setMessageType('error');
        }
      }
    };

    // Nueva función para retroceder de etapa
    const handlePreviousStage = async () => {
      setMessage('');
      setMessageType('');
      if (formData.etapaActual > 1) { // No retroceder si ya estamos en la Etapa 1
        try {
          const projectDocRef = doc(db, `artifacts/${appId}/public/data/projects`, project.id);
          await updateDoc(projectDocRef, { etapaActual: formData.etapaActual - 1, userId: userId });
          setFormData(prev => ({ ...prev, etapaActual: prev.etapaActual - 1 }));
          setMessage('Etapa retrocedida con éxito.');
          setMessageType('success');
        } catch (error) {
          console.error("Error retroceding stage:", error);
          setMessage(`Error al retroceder de etapa: ${error.message}`);
          setMessageType('error');
        }
      }
    };

    const handleDeleteProject = () => {
      setConfirmAction(() => async () => {
        setMessage('');
        setMessageType('');
        try {
          const projectDocRef = doc(db, `artifacts/${appId}/public/data/projects`, project.id);
          await deleteDoc(projectDocRef);
          setMessage('Proyecto eliminado con éxito.');
          setMessageType('success');
          setTimeout(() => setView('list'), 1500);
        } catch (error) {
          console.error("Error deleting project:", error);
          setMessage(`Error al eliminar el proyecto: ${error.message}`);
          setMessageType('error');
        } finally {
          setShowConfirmModal(false);
        }
      });
      setShowConfirmModal(true);
    };

    const renderCommonAcquisitionFields = () => (
      <>
        <div className="mb-4">
          <label htmlFor="proveedorSeleccionado" className="block text-gray-700 text-sm font-bold mb-2">Proveedor Seleccionado:</label>
          <input
            type="text"
            id="proveedorSeleccionado"
            name="proveedorSeleccionado"
            value={formData.proveedorSeleccionado}
            onChange={handleChange}
            className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="mb-4">
          <label htmlFor="despachanteAduana" className="block text-gray-700 text-sm font-bold mb-2">Despachante de Aduana:</label>
          <select
            id="despachanteAduana"
            name="despachanteAduana"
            value={formData.despachanteAduana}
            onChange={handleChange}
            className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Selecciona un despachante</option>
            {despachantesAduana.map(option => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </div>
        <div className="mb-4">
          <label htmlFor="numeroFactura" className="block text-gray-700 text-sm font-bold mb-2">Número de Factura:</label>
          <input
            type="text"
            id="numeroFactura"
            name="numeroFactura"
            value={formData.numeroFactura}
            onChange={handleChange}
            className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="mb-4">
          <label htmlFor="fechaFactura" className="block text-gray-700 text-sm font-bold mb-2">Fecha de Factura:</label>
          <input
            type="date"
            id="fechaFactura"
            name="fechaFactura"
            value={formData.fechaFactura}
            onChange={handleChange}
            className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="mb-4">
          <label htmlFor="valorFactura" className="block text-gray-700 text-sm font-bold mb-2">Valor de Factura:</label>
          <input
            type="number"
            id="valorFactura"
            name="valorFactura"
            value={formData.valorFactura}
            onChange={handleChange}
            step="0.01"
            className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="mb-4">
          <label htmlFor="condicionVenta" className="block text-gray-700 text-sm font-bold mb-2">Condición de Venta:</label>
          <input
            type="text"
            id="condicionVenta"
            name="condicionVenta"
            value={formData.condicionVenta}
            onChange={handleChange}
            className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="mb-4">
          <label htmlFor="condicionPago" className="block text-gray-700 text-sm font-bold mb-2">Condición de Pago:</label>
          <input
            type="text"
            id="condicionPago"
            name="condicionPago"
            value={formData.condicionPago}
            onChange={handleChange}
            className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="mb-4">
          <label htmlFor="viaTransporte" className="block text-gray-700 text-sm font-bold mb-2">Vía de Transporte:</label>
          <select
            id="viaTransporte"
            name="viaTransporte"
            value={formData.viaTransporte}
            onChange={handleChange}
            className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Selecciona una vía</option>
            {viasTransporte.map(option => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </div>
      </>
    );

    const renderStageFields = () => {
      switch (formData.etapaActual) {
        case 1: // Etapa 1: Necesidad de Compra
          return (
            <>
              <div className="mb-4">
                <label htmlFor="solicitante" className="block text-gray-700 text-sm font-bold mb-2">Solicitante:</label>
                <input
                  type="text"
                  id="solicitante"
                  name="solicitante"
                  value={formData.solicitante}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
              <div className="mb-4">
                <label htmlFor="fechaSolicitud" className="block text-gray-700 text-sm font-bold mb-2">Fecha de Solicitud:</label>
                <input
                  type="date"
                  id="fechaSolicitud"
                  name="fechaSolicitud"
                  value={formData.fechaSolicitud}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
              <div className="mb-4">
                <label htmlFor="descripcionProducto" className="block text-gray-700 text-sm font-bold mb-2">Descripción del Producto:</label>
                <textarea
                  id="descripcionProducto"
                  name="descripcionProducto"
                  value={formData.descripcionProducto}
                  onChange={handleChange}
                  rows="3"
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                ></textarea>
              </div>
              <div className="mb-4">
                <label htmlFor="sector" className="block text-gray-700 text-sm font-bold mb-2">Sector:</label>
                <input
                  type="text"
                  id="sector"
                  name="sector"
                  value={formData.sector}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="mb-4">
                <label htmlFor="cantidadProyectada" className="block text-gray-700 text-sm font-bold mb-2">Cantidad Proyectada:</label>
                <input
                  type="number"
                  id="cantidadProyectada"
                  name="cantidadProyectada"
                  value={formData.cantidadProyectada}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="mb-4">
                <label htmlFor="fechaEstimadaEntrega" className="block text-gray-700 text-sm font-bold mb-2">Fecha Estimada de Entrega:</label>
                <input
                  type="date"
                  id="fechaEstimadaEntrega"
                  name="fechaEstimadaEntrega"
                  value={formData.fechaEstimadaEntrega}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="mb-4">
                <label htmlFor="precioLocal" className="block text-gray-700 text-sm font-bold mb-2">Precio Local:</label>
                <input
                  type="number"
                  id="precioLocal"
                  name="precioLocal"
                  value={formData.precioLocal}
                  onChange={handleChange}
                  step="0.01"
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </>
          );
        case 2: // Etapa 2: Datos del Producto
          return (
            <>
              <div className="mb-4">
                <label htmlFor="datosTecnicos" className="block text-gray-700 text-sm font-bold mb-2">Datos Técnicos:</label>
                <textarea
                  id="datosTecnicos"
                  name="datosTecnicos"
                  value={formData.datosTecnicos}
                  onChange={handleChange}
                  rows="5"
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                ></textarea>
              </div>
              <div className="mb-4">
                <label htmlFor="urlPlano" className="block text-gray-700 text-sm font-bold mb-2">URL del Plano (si aplica):</label>
                <input
                  type="url"
                  id="urlPlano"
                  name="urlPlano"
                  value={formData.urlPlano}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {formData.urlPlano && (
                  <a href={formData.urlPlano} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline text-sm mt-1 block">Ver Plano</a>
                )}
              </div>
              <div className="mb-4">
                <label htmlFor="urlFichaTecnica" className="block text-gray-700 text-sm font-bold mb-2">URL de la Ficha Técnica (si aplica):</label>
                <input
                  type="url"
                  id="urlFichaTecnica"
                  name="urlFichaTecnica"
                  value={formData.urlFichaTecnica}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {formData.urlFichaTecnica && (
                  <a href={formData.urlFichaTecnica} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline text-sm mt-1 block">Ver Ficha Técnica</a>
                )}
              </div>
            </>
          );
        case 3: // Etapa 3: Factibilidad
          return (
            <>
              <div className="mb-4">
                <label htmlFor="cantidadProyectadaDisplay" className="block text-gray-700 text-sm font-bold mb-2">Cantidad Proyectada (de Etapa 1):</label>
                <input
                  type="number"
                  id="cantidadProyectadaDisplay"
                  value={formData.cantidadProyectada}
                  readOnly
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight bg-gray-100 cursor-not-allowed"
                />
              </div>
              <div className="mb-4">
                <label htmlFor="cantidadNecesaria" className="block text-gray-700 text-sm font-bold mb-2">Cantidad Necesaria (para esta etapa):</label>
                <input
                  type="number"
                  id="cantidadNecesaria"
                  name="cantidadNecesaria"
                  value={formData.cantidadNecesaria}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="mb-4">
                <label htmlFor="precioLocalDisplay" className="block text-gray-700 text-sm font-bold mb-2">Precio Local (de Etapa 1):</label>
                <input
                  type="number"
                  id="precioLocalDisplay"
                  value={formData.precioLocal}
                  readOnly
                  step="0.01"
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight bg-gray-100 cursor-not-allowed"
                />
              </div>
              <div className="mb-4">
                <label htmlFor="precioNacionalizado" className="block text-gray-700 text-sm font-bold mb-2">Precio Nacionalizado:</label>
                <input
                  type="number"
                  id="precioNacionalizado"
                  name="precioNacionalizado"
                  value={formData.precioNacionalizado}
                  onChange={handleChange}
                  step="0.01"
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="mb-4">
                <label htmlFor="url1" className="block text-gray-700 text-sm font-bold mb-2">URL 1:</label>
                <input
                  type="url"
                  id="url1"
                  name="url1"
                  value={formData.url1}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {formData.url1 && (
                  <a href={formData.url1} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline text-sm mt-1 block">Ver URL 1</a>
                )}
              </div>
              <div className="mb-4">
                <label htmlFor="url2" className="block text-gray-700 text-sm font-bold mb-2">URL 2:</label>
                <input
                  type="url"
                  id="url2"
                  name="url2"
                  value={formData.url2}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {formData.url2 && (
                  <a href={formData.url2} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline text-sm mt-1 block">Ver URL 2</a>
                )}
              </div>
              <div className="mb-4">
                <label htmlFor="url3" className="block text-gray-700 text-sm font-bold mb-2">URL 3:</label>
                <input
                  type="url"
                  id="url3"
                  name="url3"
                  value={formData.url3}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {formData.url3 && (
                  <a href={formData.url3} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline text-sm mt-1 block">Ver URL 3</a>
                )}
              </div>
              <div className="mb-4">
                <label htmlFor="factibilidadFinanciera" className="block text-gray-700 text-sm font-bold mb-2">Factibilidad Financiera:</label>
                <select
                  id="factibilidadFinanciera"
                  name="factibilidadFinanciera"
                  value={formData.factibilidadFinanciera}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Selecciona una opción</option>
                  <option value="Factible">Factible</option>
                  <option value="No Factible">No Factible</option>
                </select>
              </div>
              <div className="mb-4">
                <label htmlFor="evaluacion" className="block text-gray-700 text-sm font-bold mb-2">Evaluación (Análisis y Definición):</label>
                <textarea
                  id="evaluacion"
                  name="evaluacion"
                  value={formData.evaluacion}
                  onChange={handleChange}
                  rows="3"
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                ></textarea>
              </div>
            </>
          );
        case 4: // Etapa 4: Evaluación de Compra (ahora con campos de adquisición)
          return (
            <>
              <div className="mb-4">
                <label htmlFor="tipoCompra" className="block text-gray-700 text-sm font-bold mb-2">Tipo de Compra:</label>
                <select
                  id="tipoCompra"
                  name="tipoCompra"
                  value={formData.tipoCompra}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                >
                  <option value="">Selecciona una opción</option>
                  <option value="interna">Interna</option>
                  <option value="tercerizada">Tercerizada</option>
                </select>
              </div>
              <div className="mb-6 border-t border-gray-200 pt-4 mt-4">
                <label htmlFor="obviarMuestra" className="block text-gray-700 text-sm font-bold mb-2">
                  <input
                    type="checkbox"
                    id="obviarMuestra"
                    name="obviarMuestra"
                    checked={formData.obviarMuestra}
                    onChange={handleChange}
                    className="mr-2 leading-tight"
                  />
                  Obviar Etapa de Muestra (Saltar a Adquisición)
                </label>
              </div>
              {renderCommonAcquisitionFields()} {/* Campos de adquisición aquí */}
            </>
          );
        case 5: // Etapa 5: Muestra y Pruebas
          return (
            <>
              <div className="mb-4">
                <label htmlFor="muestraSolicitada" className="block text-gray-700 text-sm font-bold mb-2">Muestra Solicitada:</label>
                <input
                  type="checkbox"
                  id="muestraSolicitada"
                  name="muestraSolicitada"
                  checked={formData.muestraSolicitada}
                  onChange={handleChange}
                  className="mr-2 leading-tight"
                />
                <span className="text-sm text-gray-700">Sí, se solicitó una muestra</span>
              </div>
              <div className="mb-4">
                <label htmlFor="otInstalacion" className="block text-gray-700 text-sm font-bold mb-2">OT de Instalación:</label>
                <input
                  type="text"
                  id="otInstalacion"
                  name="otInstalacion"
                  value={formData.otInstalacion}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="mb-4">
                <label htmlFor="numeroUnidad" className="block text-gray-700 text-sm font-bold mb-2">Número de Unidad (donde se coloca el producto):</label>
                <input
                  type="text"
                  id="numeroUnidad"
                  name="numeroUnidad"
                  value={formData.numeroUnidad}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="mb-4">
                <label htmlFor="resultadoPrueba" className="block text-gray-700 text-sm font-bold mb-2">Resultado de la Prueba (Oficina Técnica Central):</label>
                <textarea
                  id="resultadoPrueba"
                  name="resultadoPrueba"
                  value={formData.resultadoPrueba}
                  onChange={handleChange}
                  rows="3"
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                ></textarea>
              </div>
            </>
          );
        case 6: // Etapa 6: Compra (Ahora incluye campos de Etapa 4)
          return (
            <>
              <div className="mb-4">
                <label htmlFor="numeroPedido" className="block text-gray-700 text-sm font-bold mb-2">Número de Pedido:</label>
                <input
                  type="text"
                  id="numeroPedido"
                  name="numeroPedido"
                  value={formData.numeroPedido}
                  onChange={handleChange}
                  className="shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              {renderCommonAcquisitionFields()} {/* Campos de adquisición aquí */}
            </>
          );
        default:
          return null;
      }
    };

    return (
      <div className="p-6 bg-white rounded-lg shadow-md max-w-4xl mx-auto my-8">
        <h2 className="text-2xl font-bold text-gray-800 mb-6">{project ? 'Editar Proyecto' : 'Crear Nuevo Proyecto'}</h2>
        {message && (
          <div className={`p-3 mb-4 rounded-lg text-sm ${messageType === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
            {message}
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="mb-6">
            <h3 className="text-xl font-semibold text-gray-700 mb-4">Etapa Actual: {formData.etapaActual}</h3>
            {renderStageFields()}
          </div>

          <div className="flex justify-between items-center mt-6">
            <button
              type="button"
              onClick={() => setView('list')}
              className="bg-gray-300 hover:bg-gray-400 text-gray-800 font-semibold py-2 px-4 rounded-lg shadow-md transition duration-200 ease-in-out transform hover:scale-105"
            >
              Volver a la Lista
            </button>
            <div>
              {project && formData.etapaActual > 1 && ( // Mostrar botón de retroceso si no es la Etapa 1
                <button
                  type="button"
                  onClick={handlePreviousStage}
                  className="bg-yellow-600 hover:bg-yellow-700 text-white font-semibold py-2 px-4 rounded-lg shadow-md mr-3 transition duration-200 ease-in-out transform hover:scale-105"
                >
                  Retroceder a Etapa {formData.etapaActual - 1}
                </button>
              )}
              {project && formData.etapaActual < 6 && (
                <button
                  type="button"
                  onClick={handleNextStage}
                  className="bg-green-600 hover:bg-green-700 text-white font-semibold py-2 px-4 rounded-lg shadow-md mr-3 transition duration-200 ease-in-out transform hover:scale-105"
                >
                  {formData.etapaActual === 4 && formData.obviarMuestra ? 'Avanzar a Etapa 6' : `Avanzar a Etapa ${formData.etapaActual + 1}`}
                </button>
              )}
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg shadow-md transition duration-200 ease-in-out transform hover:scale-105"
              >
                {project ? 'Guardar Cambios' : 'Crear Proyecto'}
              </button>
            </div>
          </div>
          {project && (
            <div className="mt-6 text-right">
              <button
                type="button"
                onClick={handleDeleteProject}
                className="bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded-lg shadow-md transition duration-200 ease-in-out transform hover:scale-105"
              >
                Eliminar Proyecto
              </button>
            </div>
          )}
        </form>
        {showConfirmModal && (
          <ConfirmationModal
            message="¿Estás seguro de que quieres eliminar este proyecto?"
            onConfirm={confirmAction}
            onCancel={() => setShowConfirmModal(false)}
          />
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-100 font-sans antialiased">
      <header className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white p-4 shadow-lg">
        <div className="container mx-auto flex justify-between items-center">
          <h1 className="text-3xl font-extrabold">Gestor de Compras Internacionales</h1>
        </div>
      </header>

      <main className="container mx-auto p-4">
        {view === 'list' && (
          <ProjectList setView={setView} setSelectedProject={setSelectedProject} />
        )}
        {(view === 'create' || view === 'edit') && (
          <ProjectForm project={selectedProject} setView={setView} />
        )}
      </main>
    </div>
  );
};

// Envuelve la aplicación con el proveedor de Firebase
export default function WrappedApp() {
  return (
    <FirebaseProvider>
      <App />
    </FirebaseProvider>
  );
}
