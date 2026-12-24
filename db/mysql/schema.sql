-- Micro SC | MySQL 8.4 | Crea las tablas ausentes en la base seleccionada.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `USUARIO` (
  `id_usuario` BIGINT PRIMARY KEY NOT NULL,
  `nombre` VARCHAR(255) NOT NULL,
  `correo` VARCHAR(160) NOT NULL,
  `clave_hash` VARCHAR(255),
  UNIQUE KEY `USUARIO_correo_unique` (`correo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `ADMINISTRADOR` (
  `id_usuario` BIGINT PRIMARY KEY NOT NULL,
  FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO`(`id_usuario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `CONDUCTOR` (
  `id_usuario` BIGINT PRIMARY KEY NOT NULL,
  `licencia` VARCHAR(30) NOT NULL,
  FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO`(`id_usuario`),
  UNIQUE KEY `CONDUCTOR_licencia_unique` (`licencia`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `PASAJERO` (
  `id_usuario` BIGINT PRIMARY KEY NOT NULL,
  FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO`(`id_usuario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `ESTUDIANTE` (
  `id_usuario` BIGINT PRIMARY KEY NOT NULL,
  `acreditacion` VARCHAR(100) NOT NULL,
  FOREIGN KEY (`id_usuario`) REFERENCES `PASAJERO`(`id_usuario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `LINEA` (
  `id_linea` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `numero` VARCHAR(5) NOT NULL,
  `nombre` VARCHAR(255) NOT NULL,
  `actualizado` DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL,
  UNIQUE KEY `LINEA_numero_unique` (`numero`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `PARADA` (
  `id_parada` BIGINT PRIMARY KEY NOT NULL,
  `nombre` VARCHAR(255) NOT NULL,
  `ubicacion` VARCHAR(255) NOT NULL,
  `x` BIGINT NOT NULL,
  `y` BIGINT NOT NULL,
  UNIQUE KEY `PARADA_nombre_ubicacion_unique` (`nombre`,`ubicacion`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `RECORRIDO` (
  `id_recorrido` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `id_linea` BIGINT NOT NULL,
  `origen` VARCHAR(255) NOT NULL,
  `destino` VARCHAR(255) NOT NULL,
  `sentido` VARCHAR(12) NOT NULL,
  `actualizado` DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL,
  FOREIGN KEY (`id_linea`) REFERENCES `LINEA`(`id_linea`),
  CONSTRAINT `sentido_valido` CHECK(`sentido` in ('Ida','Vuelta')),
  UNIQUE KEY `RECORRIDO_id_linea_sentido_unique` (`id_linea`,`sentido`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `DETALLE_RECORRIDO` (
  `id_recorrido` BIGINT NOT NULL,
  `orden` BIGINT NOT NULL,
  `id_parada` BIGINT NOT NULL,
  PRIMARY KEY(`id_recorrido`, `orden`),
  FOREIGN KEY (`id_recorrido`) REFERENCES `RECORRIDO`(`id_recorrido`),
  FOREIGN KEY (`id_parada`) REFERENCES `PARADA`(`id_parada`),
  CONSTRAINT `orden_positivo` CHECK(`orden`>0),
  UNIQUE KEY `parada_por_recorrido` (`id_recorrido`,`id_parada`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `HORARIO` (
  `id_horario` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `id_linea` BIGINT NOT NULL,
  `hora_inicio` VARCHAR(5) NOT NULL,
  `hora_fin` VARCHAR(5) NOT NULL,
  `dias_servicio` VARCHAR(100) NOT NULL,
  `actualizado` DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL,
  FOREIGN KEY (`id_linea`) REFERENCES `LINEA`(`id_linea`),
  CONSTRAINT `franja` CHECK(`hora_inicio` < `hora_fin`),
  UNIQUE KEY `HORARIO_id_linea_dias_servicio_unique` (`id_linea`,`dias_servicio`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `TARIFA` (
  `id_tarifa` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `id_linea` BIGINT NOT NULL,
  `tipo` VARCHAR(100) NOT NULL,
  `monto` DECIMAL(12,2) NOT NULL,
  `fuente` VARCHAR(100) NOT NULL,
  `vigencia` VARCHAR(100) NOT NULL,
  FOREIGN KEY (`id_linea`) REFERENCES `LINEA`(`id_linea`),
  CONSTRAINT `tipo_valido` CHECK(`tipo` in ('General','Estudiantil','Nocturna')),
  CONSTRAINT `tarifa_positiva` CHECK(`monto` >= 0),
  UNIQUE KEY `TARIFA_id_linea_tipo_unique` (`id_linea`,`tipo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `MICRO` (
  `id_micro` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `id_linea` BIGINT NOT NULL,
  `id_conductor` BIGINT,
  `placa` VARCHAR(12) NOT NULL,
  `codigo` VARCHAR(16) NOT NULL,
  `estado_servicio` VARCHAR(100) NOT NULL,
  `actualizado` DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL,
  FOREIGN KEY (`id_linea`) REFERENCES `LINEA`(`id_linea`),
  FOREIGN KEY (`id_conductor`) REFERENCES `CONDUCTOR`(`id_usuario`),
  CONSTRAINT `estado_valido` CHECK(`estado_servicio` in ('En servicio','Fuera de servicio')),
  UNIQUE KEY `MICRO_id_conductor_unique` (`id_conductor`),
  UNIQUE KEY `MICRO_placa_unique` (`placa`),
  UNIQUE KEY `MICRO_codigo_unique` (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `REPORTE` (
  `id_reporte` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `id_pasajero` BIGINT NOT NULL,
  `id_admin` BIGINT,
  `id_linea` BIGINT,
  `fecha` VARCHAR(16) NOT NULL,
  `descripcion` VARCHAR(800) NOT NULL,
  `estado_revision` VARCHAR(100) DEFAULT 'Pendiente' NOT NULL,
  FOREIGN KEY (`id_pasajero`) REFERENCES `PASAJERO`(`id_usuario`),
  FOREIGN KEY (`id_admin`) REFERENCES `ADMINISTRADOR`(`id_usuario`),
  FOREIGN KEY (`id_linea`) REFERENCES `LINEA`(`id_linea`),
  CONSTRAINT `revision_valida` CHECK(`estado_revision` in ('Pendiente','En revisión','Revisado')),
  CONSTRAINT `asignacion` CHECK((`estado_revision`='Pendiente') = (`id_admin` IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `DENUNCIA_COBRO` (
  `id_reporte` BIGINT PRIMARY KEY NOT NULL,
  `monto_cobrado` DECIMAL(12,2) NOT NULL,
  `monto_oficial` DECIMAL(12,2) NOT NULL,
  FOREIGN KEY (`id_reporte`) REFERENCES `REPORTE`(`id_reporte`),
  CONSTRAINT `montos_validos` CHECK(`monto_cobrado` >= 0 and `monto_oficial` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `INCIDENTE` (
  `id_reporte` BIGINT PRIMARY KEY NOT NULL,
  `tipo_incidente` VARCHAR(100) NOT NULL,
  `ubicacion` VARCHAR(255) NOT NULL,
  FOREIGN KEY (`id_reporte`) REFERENCES `REPORTE`(`id_reporte`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `VIAJE` (
  `id_viaje` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `id_pasajero` BIGINT NOT NULL,
  `dispositivo` VARCHAR(32) NOT NULL,
  `sesion_activa` VARCHAR(32),
  `inicio` BIGINT NOT NULL,
  `fin` BIGINT,
  `micro_inicial` BIGINT NOT NULL,
  `origen` BIGINT NOT NULL,
  `destino` BIGINT NOT NULL,
  `micro_actual` BIGINT NOT NULL,
  `subida` BIGINT NOT NULL,
  `bajada` BIGINT NOT NULL,
  `sentido` VARCHAR(12) NOT NULL,
  `tipo` VARCHAR(100) NOT NULL,
  `importe` DECIMAL(12,2) NOT NULL,
  `version` BIGINT DEFAULT 1 NOT NULL,
  FOREIGN KEY (`id_pasajero`) REFERENCES `PASAJERO`(`id_usuario`),
  FOREIGN KEY (`micro_inicial`) REFERENCES `MICRO`(`id_micro`),
  FOREIGN KEY (`origen`) REFERENCES `PARADA`(`id_parada`),
  FOREIGN KEY (`destino`) REFERENCES `PARADA`(`id_parada`),
  FOREIGN KEY (`micro_actual`) REFERENCES `MICRO`(`id_micro`),
  FOREIGN KEY (`subida`) REFERENCES `PARADA`(`id_parada`),
  FOREIGN KEY (`bajada`) REFERENCES `PARADA`(`id_parada`),
  CONSTRAINT `importe_valido` CHECK(`importe` >= 0),
  CONSTRAINT `sesion_valida` CHECK((`fin` is null and `sesion_activa` is not null and `sesion_activa` = `dispositivo`) or (`fin` is not null and `sesion_activa` is null)),
  CONSTRAINT `sentido_viaje` CHECK(`sentido` in ('ida','vuelta')),
  UNIQUE KEY `VIAJE_sesion_activa_unique` (`sesion_activa`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `TRANSBORDO` (
  `id_transbordo` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `id_viaje` BIGINT NOT NULL,
  `viaje_pendiente` BIGINT,
  `motivo` VARCHAR(100) NOT NULL,
  `id_parada` BIGINT NOT NULL,
  `micro_origen` BIGINT NOT NULL,
  `autorizado_por` BIGINT NOT NULL,
  `id_reporte` BIGINT,
  `codigo` VARCHAR(16) NOT NULL,
  `emitido` BIGINT NOT NULL,
  `vence` BIGINT NOT NULL,
  `micro_receptor` BIGINT,
  `validado_por` BIGINT,
  `validado` BIGINT,
  `cancelado` BIGINT,
  FOREIGN KEY (`id_viaje`) REFERENCES `VIAJE`(`id_viaje`),
  FOREIGN KEY (`viaje_pendiente`) REFERENCES `VIAJE`(`id_viaje`),
  FOREIGN KEY (`id_parada`) REFERENCES `PARADA`(`id_parada`),
  FOREIGN KEY (`micro_origen`) REFERENCES `MICRO`(`id_micro`),
  FOREIGN KEY (`autorizado_por`) REFERENCES `CONDUCTOR`(`id_usuario`),
  FOREIGN KEY (`id_reporte`) REFERENCES `INCIDENTE`(`id_reporte`),
  FOREIGN KEY (`micro_receptor`) REFERENCES `MICRO`(`id_micro`),
  FOREIGN KEY (`validado_por`) REFERENCES `CONDUCTOR`(`id_usuario`),
  CONSTRAINT `motivo_valido` CHECK(`motivo` in ('Accidente','Fin de ruta')),
  CONSTRAINT `orden_fechas` CHECK(`vence` > `emitido`),
  CONSTRAINT `pendiente_coherente` CHECK((`viaje_pendiente` is not null and `viaje_pendiente`=`id_viaje` and `validado` is null and `cancelado` is null) or (`viaje_pendiente` is null and ((`validado` is null) != (`cancelado` is null)))),
  CONSTRAINT `receptor_coherente` CHECK((`validado` is null and `micro_receptor` is null and `validado_por` is null) or (`validado` is not null and `micro_receptor` is not null and `micro_receptor` != `micro_origen` and `validado_por` is not null)),
  UNIQUE KEY `TRANSBORDO_viaje_pendiente_unique` (`viaje_pendiente`),
  UNIQUE KEY `TRANSBORDO_codigo_unique` (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Acceso individual. Las fichas históricas sin CUENTA no permiten iniciar sesión.
CREATE TABLE IF NOT EXISTS CUENTA (
  id_usuario BIGINT PRIMARY KEY,
  rol ENUM('usuario','conductor','admin') NOT NULL,
  activo TINYINT NOT NULL DEFAULT 1,
  id_conductor BIGINT UNIQUE,
  creada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revision INT NOT NULL DEFAULT 1,
  CONSTRAINT rol_conductor CHECK ((rol='conductor') = (id_conductor IS NOT NULL)),
  FOREIGN KEY (id_usuario) REFERENCES USUARIO(id_usuario),
  FOREIGN KEY (id_conductor) REFERENCES CONDUCTOR(id_usuario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS SESION (
  huella BINARY(32) PRIMARY KEY,
  id_usuario BIGINT NOT NULL,
  vence BIGINT NOT NULL,
  INDEX (vence),
  FOREIGN KEY (id_usuario) REFERENCES CUENTA(id_usuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS FAVORITA (
  id_usuario BIGINT NOT NULL,
  id_linea BIGINT NOT NULL,
  PRIMARY KEY (id_usuario,id_linea),
  FOREIGN KEY (id_usuario) REFERENCES CUENTA(id_usuario) ON DELETE CASCADE,
  FOREIGN KEY (id_linea) REFERENCES LINEA(id_linea) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS OPERACION (
 id INT PRIMARY KEY, estado JSON NOT NULL
) ENGINE=InnoDB;
INSERT IGNORE INTO OPERACION VALUES(1,JSON_OBJECT());

CREATE TABLE IF NOT EXISTS TRAZADO (
  id_linea BIGINT PRIMARY KEY,
  geometria JSON NOT NULL,
  FOREIGN KEY (id_linea) REFERENCES LINEA(id_linea) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
