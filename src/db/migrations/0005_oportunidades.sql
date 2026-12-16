CREATE TABLE `prospeccao_oportunidades` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`empresa` text NOT NULL,
	`cargo` text NOT NULL,
	`fonte` text NOT NULL,
	`link` text,
	`cidade` text,
	`segmento` text,
	`servico` text,
	`email` text,
	`emailOrigem` text,
	`observacao` text,
	`status` text DEFAULT 'nova' NOT NULL,
	`enviadaPlanilhaEm` text,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
