CREATE TABLE `ADMINISTRADOR` (
	`id_usuario` integer PRIMARY KEY NOT NULL,
	FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO`(`id_usuario`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `CONDUCTOR` (
	`id_usuario` integer PRIMARY KEY NOT NULL,
	`licencia` text NOT NULL,
	FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO`(`id_usuario`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `CONDUCTOR_licencia_unique` ON `CONDUCTOR` (`licencia`);--> statement-breakpoint
CREATE TABLE `DENUNCIA_COBRO` (
	`id_reporte` integer PRIMARY KEY NOT NULL,
	`monto_cobrado` real NOT NULL,
	`monto_oficial` real NOT NULL,
	FOREIGN KEY (`id_reporte`) REFERENCES `REPORTE`(`id_reporte`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "montos_validos" CHECK("DENUNCIA_COBRO"."monto_cobrado" >= 0 and "DENUNCIA_COBRO"."monto_oficial" >= 0)
);
--> statement-breakpoint
CREATE TABLE `DETALLE_RECORRIDO` (
	`id_recorrido` integer NOT NULL,
	`orden` integer NOT NULL,
	`id_parada` integer NOT NULL,
	PRIMARY KEY(`id_recorrido`, `orden`),
	FOREIGN KEY (`id_recorrido`) REFERENCES `RECORRIDO`(`id_recorrido`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`id_parada`) REFERENCES `PARADA`(`id_parada`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "orden_positivo" CHECK("DETALLE_RECORRIDO"."orden">0)
);
--> statement-breakpoint
CREATE TABLE `ESTUDIANTE` (
	`id_usuario` integer PRIMARY KEY NOT NULL,
	`acreditacion` text NOT NULL,
	FOREIGN KEY (`id_usuario`) REFERENCES `PASAJERO`(`id_usuario`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `HORARIO` (
	`id_horario` integer PRIMARY KEY NOT NULL,
	`id_linea` integer NOT NULL,
	`hora_inicio` text NOT NULL,
	`hora_fin` text NOT NULL,
	`dias_servicio` text NOT NULL,
	`actualizado` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`id_linea`) REFERENCES `LINEA`(`id_linea`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "franja" CHECK("HORARIO"."hora_inicio" < "HORARIO"."hora_fin")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `HORARIO_id_linea_dias_servicio_unique` ON `HORARIO` (`id_linea`,`dias_servicio`);--> statement-breakpoint
CREATE TABLE `INCIDENTE` (
	`id_reporte` integer PRIMARY KEY NOT NULL,
	`tipo_incidente` text NOT NULL,
	`ubicacion` text NOT NULL,
	FOREIGN KEY (`id_reporte`) REFERENCES `REPORTE`(`id_reporte`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `LINEA` (
	`id_linea` integer PRIMARY KEY NOT NULL,
	`numero` text NOT NULL,
	`nombre` text NOT NULL,
	`actualizado` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `LINEA_numero_unique` ON `LINEA` (`numero`);--> statement-breakpoint
CREATE TABLE `MICRO` (
	`id_micro` integer PRIMARY KEY NOT NULL,
	`id_linea` integer NOT NULL,
	`id_conductor` integer,
	`placa` text NOT NULL,
	`codigo` text NOT NULL,
	`estado_servicio` text NOT NULL,
	`actualizado` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`id_linea`) REFERENCES `LINEA`(`id_linea`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`id_conductor`) REFERENCES `CONDUCTOR`(`id_usuario`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "estado_valido" CHECK("MICRO"."estado_servicio" in ('En servicio','Fuera de servicio'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `MICRO_id_conductor_unique` ON `MICRO` (`id_conductor`);--> statement-breakpoint
CREATE UNIQUE INDEX `MICRO_placa_unique` ON `MICRO` (`placa`);--> statement-breakpoint
CREATE UNIQUE INDEX `MICRO_codigo_unique` ON `MICRO` (`codigo`);--> statement-breakpoint
CREATE TABLE `PARADA` (
	`id_parada` integer PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`ubicacion` text NOT NULL,
	`x` integer NOT NULL,
	`y` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `PARADA_nombre_ubicacion_unique` ON `PARADA` (`nombre`,`ubicacion`);--> statement-breakpoint
CREATE TABLE `PASAJERO` (
	`id_usuario` integer PRIMARY KEY NOT NULL,
	FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO`(`id_usuario`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `RECORRIDO` (
	`id_recorrido` integer PRIMARY KEY NOT NULL,
	`id_linea` integer NOT NULL,
	`origen` text NOT NULL,
	`destino` text NOT NULL,
	`sentido` text NOT NULL,
	`actualizado` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`id_linea`) REFERENCES `LINEA`(`id_linea`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "sentido_valido" CHECK("RECORRIDO"."sentido" in ('Ida','Vuelta'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `RECORRIDO_id_linea_sentido_unique` ON `RECORRIDO` (`id_linea`,`sentido`);--> statement-breakpoint
CREATE TABLE `REPORTE` (
	`id_reporte` integer PRIMARY KEY NOT NULL,
	`id_pasajero` integer NOT NULL,
	`id_admin` integer,
	`id_linea` integer,
	`fecha` text NOT NULL,
	`descripcion` text NOT NULL,
	`estado_revision` text DEFAULT 'Pendiente' NOT NULL,
	FOREIGN KEY (`id_pasajero`) REFERENCES `PASAJERO`(`id_usuario`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`id_admin`) REFERENCES `ADMINISTRADOR`(`id_usuario`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`id_linea`) REFERENCES `LINEA`(`id_linea`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "revision_valida" CHECK("REPORTE"."estado_revision" in ('Pendiente','En revisión','Revisado')),
	CONSTRAINT "asignacion" CHECK(("REPORTE"."estado_revision"='Pendiente') = ("REPORTE"."id_admin" IS NULL))
);
--> statement-breakpoint
CREATE TABLE `TARIFA` (
	`id_tarifa` integer PRIMARY KEY NOT NULL,
	`id_linea` integer NOT NULL,
	`tipo` text NOT NULL,
	`monto` real NOT NULL,
	`fuente` text NOT NULL,
	`vigencia` text NOT NULL,
	FOREIGN KEY (`id_linea`) REFERENCES `LINEA`(`id_linea`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "tipo_valido" CHECK("TARIFA"."tipo" in ('General','Estudiantil','Nocturna')),
	CONSTRAINT "tarifa_positiva" CHECK("TARIFA"."monto" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `TARIFA_id_linea_tipo_unique` ON `TARIFA` (`id_linea`,`tipo`);--> statement-breakpoint
CREATE TABLE `USUARIO` (
	`id_usuario` integer PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`correo` text NOT NULL,
	`clave_hash` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `USUARIO_correo_unique` ON `USUARIO` (`correo`);