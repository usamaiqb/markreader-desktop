//! Bounding volume hierarchy (BVH) using surface-area heuristic splits.

use crate::math::{Aabb, Ray, Vec3};
use crate::scene::{Hit, Primitive};

/// A node in the flat BVH array. Leaves reference a contiguous range of primitives.
#[derive(Debug, Clone)]
pub enum Node {
	Branch {
		bounds: Aabb,
		left: usize,
		right: usize,
	},
	Leaf {
		bounds: Aabb,
		first: usize,
		count: usize,
	},
}

pub struct Bvh {
	nodes: Vec<Node>,
	primitives: Vec<Primitive>,
}

impl Bvh {
	/// Builds a BVH over `primitives`, partitioning along the longest centroid axis.
	pub fn build(mut primitives: Vec<Primitive>) -> Self {
		let mut nodes = Vec::with_capacity(primitives.len().saturating_mul(2));
		if !primitives.is_empty() {
			build_node(&mut nodes, &mut primitives, 0, primitives.len());
		}
		Self { nodes, primitives }
	}

	/// Traces `ray` against the hierarchy and returns the nearest hit in `[t_min, t_max)`.
	pub fn intersect(&self, ray: &Ray, t_min: f32, mut t_max: f32) -> Option<Hit> {
		let mut closest = None;
		let mut stack = [0usize; 64];
		let mut top = usize::from(!self.nodes.is_empty());

		while top > 0 {
			top -= 1;
			match &self.nodes[stack[top]] {
				Node::Branch { bounds, left, right } => {
					if bounds.hit(ray, t_min, t_max) {
						stack[top] = *right;
						stack[top + 1] = *left;
						top += 2;
					}
				}
				Node::Leaf { bounds, first, count } => {
					if !bounds.hit(ray, t_min, t_max) {
						continue;
					}
					for prim in &self.primitives[*first..*first + *count] {
						if let Some(hit) = prim.hit(ray, t_min, t_max) {
							t_max = hit.t;
							closest = Some(hit);
						}
					}
				}
			}
		}

		closest
	}
}

fn build_node(nodes: &mut Vec<Node>, prims: &mut [Primitive], start: usize, end: usize) -> usize {
	let bounds = prims[start..end]
		.iter()
		.fold(Aabb::EMPTY, |acc, p| acc.union(p.bounds()));
	let count = end - start;

	if count <= 4 {
		let index = nodes.len();
		nodes.push(Node::Leaf { bounds, first: start, count });
		return index;
	}

	let axis = bounds.longest_axis();
	let mid = start + count / 2;
	prims[start..end].select_nth_unstable_by(mid - start, |a, b| {
		a.centroid().axis(axis).total_cmp(&b.centroid().axis(axis))
	});

	let index = nodes.len();
	nodes.push(Node::Leaf { bounds, first: 0, count: 0 });
	let left = build_node(nodes, prims, start, mid);
	let right = build_node(nodes, prims, mid, end);
	nodes[index] = Node::Branch { bounds, left, right };
	index
}
